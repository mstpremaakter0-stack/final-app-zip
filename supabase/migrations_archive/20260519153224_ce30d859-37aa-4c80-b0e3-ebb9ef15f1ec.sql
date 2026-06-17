-- Final Rider Dispatch Logic per owner spec
-- 1. Only confirmed/preparing/ready orders can dispatch (pending blocked)
-- 2. Exclude riders who completed a delivery within last 5 minutes
-- 3. Order purely by nearest distance (no radius cap — expand outward automatically)
-- 4. Clear "no riders available" reason when nobody qualifies

CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD; v_rest RECORD;
  v_timeout_sec int; v_max_conc int;
  v_pick RECORD; v_req_id uuid;
BEGIN
  SELECT id, restaurant_id, rider_id, status, customer_lat, customer_lng, fulfillment_type, created_at
    INTO v_order FROM online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','order_not_found'); END IF;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'already_assigned',true); END IF;
  IF v_order.fulfillment_type <> 'delivery' THEN RETURN jsonb_build_object('ok',false,'reason','not_delivery'); END IF;

  -- Spec rule #1: Owner must confirm order before any rider call
  IF v_order.status = 'pending' THEN
    RETURN jsonb_build_object('ok',false,'reason','not_confirmed','message','অর্ডার আগে Confirm করুন');
  END IF;
  IF v_order.status NOT IN ('confirmed','preparing','ready') THEN
    RETURN jsonb_build_object('ok',false,'reason','wrong_status','status',v_order.status);
  END IF;

  IF EXISTS (SELECT 1 FROM rider_order_requests WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok',true,'already_pending',true);
  END IF;

  SELECT id, latitude, longitude INTO v_rest FROM restaurants WHERE id = v_order.restaurant_id;
  IF v_rest.latitude IS NULL OR v_rest.longitude IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','restaurant_no_coords');
  END IF;

  SELECT COALESCE(rider_request_timeout_sec,15),
         COALESCE(rider_max_concurrent,2)
    INTO v_timeout_sec, v_max_conc
    FROM platform_settings WHERE id = 1;

  -- Pick nearest eligible rider:
  --   online + approved + active + recent ping
  --   not already requested for this order
  --   active concurrent < cap
  --   NO delivery completed in last 5 minutes (5-min cooldown rule)
  WITH already AS (
    SELECT DISTINCT rider_id FROM rider_order_requests WHERE online_order_id = p_order_id
  ),
  active_counts AS (
    SELECT rider_id, count(*) cnt FROM online_orders
     WHERE status IN ('ready','picked_up','on_the_way') AND rider_id IS NOT NULL
     GROUP BY rider_id
  ),
  recent_deliv AS (
    SELECT rider_id FROM online_orders
     WHERE status = 'delivered'
       AND delivered_at IS NOT NULL
       AND delivered_at > now() - interval '5 minutes'
       AND rider_id IS NOT NULL
     GROUP BY rider_id
  )
  SELECT r.id, r.user_id, r.name,
         public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                              v_rest.latitude::float8, v_rest.longitude::float8) AS dist_km
    INTO v_pick
    FROM riders r
    LEFT JOIN active_counts ac ON ac.rider_id = r.id
   WHERE r.is_online = true AND r.is_active = true
     AND r.verification_status = 'approved'
     AND r.current_lat IS NOT NULL AND r.current_lng IS NOT NULL
     AND COALESCE(r.last_ping_at, now()) > now() - interval '5 minutes'
     AND r.id NOT IN (SELECT rider_id FROM already)
     AND r.id NOT IN (SELECT rider_id FROM recent_deliv)  -- 5-min cooldown
     AND COALESCE(ac.cnt,0) < COALESCE(r.max_concurrent, v_max_conc)
   ORDER BY dist_km ASC  -- nearest first, expand outward automatically
   LIMIT 1;

  IF v_pick.id IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','no_riders_available',
                              'message','কোনো Rider Available নাই, আবার Try করুন।');
  END IF;

  INSERT INTO rider_order_requests (online_order_id, rider_id, distance_km, priority, expires_at)
  VALUES (p_order_id, v_pick.id, round(v_pick.dist_km::numeric, 2), 100,
          now() + make_interval(secs => v_timeout_sec))
  RETURNING id INTO v_req_id;

  UPDATE online_orders SET assignment_attempts = COALESCE(assignment_attempts,0) + 1 WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true, 'request_id', v_req_id, 'rider_id', v_pick.id,
                            'rider_user_id', v_pick.user_id, 'rider_name', v_pick.name,
                            'distance_km', v_pick.dist_km);
END;
$function$;