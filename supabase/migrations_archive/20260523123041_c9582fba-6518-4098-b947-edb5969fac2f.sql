CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD; v_rest RECORD;
  v_pickup_lat numeric; v_pickup_lng numeric;
  v_timeout_sec int; v_max_conc int; v_max_radius numeric; v_broadcast_n int;
  v_picked_count int := 0;
  v_first_rider RECORD;
  v_rec RECORD;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found'); END IF;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already_assigned', true); END IF;
  IF COALESCE(v_order.fulfillment_type,'delivery') NOT IN ('delivery','preorder_delivery') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_delivery'); END IF;
  IF v_order.status = 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_confirmed', 'message','অর্ডার আগে Confirm করুন'); END IF;
  IF v_order.status NOT IN ('confirmed','preparing','ready') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'wrong_status', 'status', v_order.status); END IF;

  IF EXISTS (SELECT 1 FROM public.rider_order_requests
              WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok', true, 'already_pending', true);
  END IF;

  IF v_order.restaurant_id IS NOT NULL THEN
    SELECT latitude, longitude INTO v_rest FROM public.restaurants WHERE id = v_order.restaurant_id;
    v_pickup_lat := v_rest.latitude; v_pickup_lng := v_rest.longitude;
  END IF;
  v_pickup_lat := COALESCE(v_pickup_lat, NULLIF(v_order.service_details->>'pickup_lat','')::numeric, v_order.customer_lat);
  v_pickup_lng := COALESCE(v_pickup_lng, NULLIF(v_order.service_details->>'pickup_lng','')::numeric, v_order.customer_lng);

  SELECT COALESCE(rider_request_timeout_sec,30), COALESCE(rider_max_concurrent,2),
         COALESCE(max_delivery_radius_km,10), COALESCE(rider_broadcast_count,3)
    INTO v_timeout_sec, v_max_conc, v_max_radius, v_broadcast_n
    FROM public.platform_settings WHERE id = 1;

  -- Build candidate set, score them, take top N
  -- IMPORTANT: only exclude riders that currently have a PENDING (not yet expired) request
  -- or that REJECTED very recently (last 60s). This way retries can re-broadcast to riders
  -- whose previous request expired or who rejected a while ago.
  FOR v_rec IN
    WITH already AS (
      SELECT DISTINCT rider_id
        FROM public.rider_order_requests
       WHERE online_order_id = p_order_id
         AND (
           (status = 'pending' AND expires_at > now())
           OR (status = 'rejected' AND responded_at > now() - interval '60 seconds')
         )
    ), active_counts AS (
      SELECT rider_id, count(*) cnt FROM public.online_orders
       WHERE status IN ('ready','picked_up','on_the_way') AND rider_id IS NOT NULL GROUP BY rider_id
    ), eligible AS (
      SELECT r.id, r.user_id, r.name,
             CASE WHEN v_pickup_lat IS NOT NULL AND r.current_lat IS NOT NULL
                  THEN public._haversine_km(r.current_lat::float8, r.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8)::numeric
                  ELSE COALESCE(v_order.distance_km, 0)::numeric
             END AS dist_km
        FROM public.riders r
        LEFT JOIN active_counts ac ON ac.rider_id = r.id
       WHERE r.is_online = true AND r.is_active = true AND r.verification_status = 'approved'
         AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '3 minutes'
         AND r.id NOT IN (SELECT rider_id FROM already)
         AND COALESCE(ac.cnt,0) < COALESCE(r.max_concurrent, v_max_conc)
    )
    SELECT id, user_id, name, dist_km,
           public.compute_rider_score(id, dist_km::numeric, v_max_radius::numeric) AS score
      FROM eligible
     WHERE dist_km IS NULL OR dist_km <= v_max_radius
     ORDER BY score DESC NULLS LAST, dist_km ASC NULLS LAST
     LIMIT v_broadcast_n
  LOOP
    INSERT INTO public.rider_order_requests (online_order_id, rider_id, status, distance_km, sent_at, expires_at)
    VALUES (p_order_id, v_rec.id, 'pending', v_rec.dist_km, now(), now() + (v_timeout_sec || ' seconds')::interval);
    v_picked_count := v_picked_count + 1;
    IF v_first_rider IS NULL THEN v_first_rider := v_rec; END IF;
  END LOOP;

  IF v_picked_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_rider_available',
                              'message','কাছাকাছি কোনো রাইডার নেই — আবার চেষ্টা করুন বা নিজে assign করুন', 'suggest_manual', true);
  END IF;

  UPDATE public.online_orders
     SET assignment_attempts = COALESCE(assignment_attempts,0) + 1, updated_at = now()
   WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true,
    'broadcast_count', v_picked_count,
    'rider_id', v_first_rider.id, 'rider_user_id', v_first_rider.user_id,
    'rider_name', v_first_rider.name, 'dist_km', v_first_rider.dist_km);
END $function$;