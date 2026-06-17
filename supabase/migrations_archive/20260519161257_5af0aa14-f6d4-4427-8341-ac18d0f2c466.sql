
-- ============================================================
-- Phase A: Rider Dispatch Reliability
-- ============================================================

-- 1. Update rider_dispatch_next: wallet check + radius cap + timeout default 30
CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_rest  RECORD;
  v_pick  RECORD;
  v_timeout_sec int;
  v_max_conc int;
  v_max_radius numeric;
  v_radius_tier numeric;
BEGIN
  SELECT id, restaurant_id, rider_id, status, customer_lat, customer_lng, fulfillment_type, created_at
    INTO v_order FROM online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','order_not_found'); END IF;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'already_assigned',true); END IF;
  IF v_order.fulfillment_type <> 'delivery' THEN RETURN jsonb_build_object('ok',false,'reason','not_delivery'); END IF;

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

  SELECT COALESCE(rider_request_timeout_sec, 30),
         COALESCE(rider_max_concurrent, 2),
         COALESCE(max_delivery_radius_km, 10)
    INTO v_timeout_sec, v_max_conc, v_max_radius
    FROM platform_settings WHERE id = 1;

  -- Tiered radius expansion: try 3km, then 6km, then full cap
  FOR v_radius_tier IN
    SELECT * FROM (VALUES (3.0::numeric), (6.0::numeric), (v_max_radius)) AS t(r)
    WHERE t.r <= v_max_radius OR t.r = (SELECT MIN(r) FROM (VALUES (3.0::numeric), (6.0::numeric)) AS x(r))
  LOOP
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
       AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '90 seconds'
       AND COALESCE(r.wallet_balance, 0) >= 0   -- wallet negative block
       AND r.id NOT IN (SELECT rider_id FROM already)
       AND r.id NOT IN (SELECT rider_id FROM recent_deliv)
       AND COALESCE(ac.cnt, 0) < COALESCE(r.max_concurrent, v_max_conc)
       AND public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                v_rest.latitude::float8, v_rest.longitude::float8) <= v_radius_tier
     ORDER BY dist_km ASC
     LIMIT 1;

    IF v_pick.id IS NOT NULL THEN
      EXIT;  -- found rider in this tier
    END IF;
  END LOOP;

  IF v_pick.id IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','no_rider_available');
  END IF;

  INSERT INTO rider_order_requests (online_order_id, rider_id, status, distance_km, sent_at, expires_at)
  VALUES (p_order_id, v_pick.id, 'pending', v_pick.dist_km,
          now(), now() + (v_timeout_sec || ' seconds')::interval);

  RETURN jsonb_build_object('ok',true,'rider_id',v_pick.id,'rider_name',v_pick.name,'dist_km',v_pick.dist_km);
END;
$function$;


-- 2. Stale rider auto-offline function
CREATE OR REPLACE FUNCTION public.mark_stale_riders_offline()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_count int := 0;
BEGIN
  UPDATE riders
     SET is_online = false,
         updated_at = now()
   WHERE is_online = true
     AND COALESCE(last_ping_at, location_updated_at) < now() - interval '90 seconds';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('marked_offline', v_count);
END;
$function$;


-- 3. Combined background tick: dispatch + stale check (run every 10s by pg_cron)
CREATE OR REPLACE FUNCTION public.rider_dispatch_background_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_dispatch jsonb; v_stale jsonb;
BEGIN
  v_stale := public.mark_stale_riders_offline();
  v_dispatch := public.rider_dispatch_tick();
  RETURN jsonb_build_object('stale', v_stale, 'dispatch', v_dispatch, 'ran_at', now());
END;
$function$;


-- 4. Schedule via pg_cron — every 10 seconds
-- Unschedule any prior job with same name first
DO $$
DECLARE jid bigint;
BEGIN
  FOR jid IN SELECT jobid FROM cron.job WHERE jobname = 'rider_dispatch_tick_10s'
  LOOP
    PERFORM cron.unschedule(jid);
  END LOOP;
END $$;

SELECT cron.schedule(
  'rider_dispatch_tick_10s',
  '10 seconds',
  $$ SELECT public.rider_dispatch_background_tick(); $$
);
