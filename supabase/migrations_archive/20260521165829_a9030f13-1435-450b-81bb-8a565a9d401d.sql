
-- ============ 1. Schema additions ============
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS festival_surge_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS festival_surge_multiplier numeric NOT NULL DEFAULT 1.5,
  ADD COLUMN IF NOT EXISTS demand_surge_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS rider_broadcast_count int NOT NULL DEFAULT 3;

UPDATE public.platform_settings SET rider_request_timeout_sec = 30 WHERE id = 1;

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS batch_id uuid,
  ADD COLUMN IF NOT EXISTS batch_sequence int,
  ADD COLUMN IF NOT EXISTS surge_multiplier_applied numeric DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_online_orders_batch_id ON public.online_orders(batch_id) WHERE batch_id IS NOT NULL;

-- ============ 2. Rider scoring ============
CREATE OR REPLACE FUNCTION public.compute_rider_score(
  p_rider_id uuid,
  p_dist_km numeric,
  p_max_radius numeric DEFAULT 10
) RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_r RECORD;
  v_dist_score numeric;
  v_rating_score numeric;
  v_completion_score numeric;
  v_online_score numeric;
  v_total_req int;
  v_minutes_since_ping numeric;
BEGIN
  SELECT rating, accepted_count, rejected_count, expired_count, last_ping_at, location_updated_at
    INTO v_r FROM public.riders WHERE id = p_rider_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Distance: closer = higher (1.0 at 0km → 0 at max_radius)
  v_dist_score := GREATEST(0, 1 - LEAST(COALESCE(p_dist_km,0), p_max_radius) / NULLIF(p_max_radius,0));

  -- Rating: 0..5 → 0..1
  v_rating_score := COALESCE(v_r.rating, 4.5) / 5.0;

  -- Completion rate: accepted / total requests
  v_total_req := COALESCE(v_r.accepted_count,0) + COALESCE(v_r.rejected_count,0) + COALESCE(v_r.expired_count,0);
  v_completion_score := CASE WHEN v_total_req = 0 THEN 0.8
                             ELSE COALESCE(v_r.accepted_count,0)::numeric / v_total_req::numeric END;

  -- Online activity: 1.0 if pinged within last 1 min, decays to 0 at 5 min
  v_minutes_since_ping := EXTRACT(EPOCH FROM (now() - COALESCE(v_r.last_ping_at, v_r.location_updated_at, now() - interval '10 minutes')))/60.0;
  v_online_score := GREATEST(0, 1 - GREATEST(0, v_minutes_since_ping - 1) / 4.0);

  RETURN ROUND((v_dist_score*0.4 + v_rating_score*0.3 + v_completion_score*0.2 + v_online_score*0.1)::numeric, 4);
END $$;

-- ============ 3. Broadcast dispatch (top N riders by score) ============
CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  FOR v_rec IN
    WITH already AS (
      SELECT DISTINCT rider_id FROM public.rider_order_requests WHERE online_order_id = p_order_id
    ), active_counts AS (
      SELECT rider_id, count(*) cnt FROM public.online_orders
       WHERE status IN ('ready','picked_up','on_the_way') AND rider_id IS NOT NULL GROUP BY rider_id
    ), eligible AS (
      SELECT r.id, r.user_id, r.name,
             CASE WHEN v_pickup_lat IS NOT NULL AND r.current_lat IS NOT NULL
                  THEN public._haversine_km(r.current_lat::float8, r.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8)
                  ELSE COALESCE(v_order.distance_km, 0)
             END AS dist_km
        FROM public.riders r
        LEFT JOIN active_counts ac ON ac.rider_id = r.id
       WHERE r.is_online = true AND r.is_active = true AND r.verification_status = 'approved'
         AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '3 minutes'
         AND r.id NOT IN (SELECT rider_id FROM already)
         AND COALESCE(ac.cnt,0) < COALESCE(r.max_concurrent, v_max_conc)
    )
    SELECT id, user_id, name, dist_km,
           public.compute_rider_score(id, dist_km, v_max_radius) AS score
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
                              'message','কাছাকাছি কোনো রাইডার নেই — নিজে assign করুন', 'suggest_manual', true);
  END IF;

  UPDATE public.online_orders
     SET assignment_attempts = COALESCE(assignment_attempts,0) + 1, updated_at = now()
   WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true,
    'broadcast_count', v_picked_count,
    'rider_id', v_first_rider.id, 'rider_user_id', v_first_rider.user_id,
    'rider_name', v_first_rider.name, 'dist_km', v_first_rider.dist_km);
END $$;

-- ============ 4. Reject handler (penalty + trigger next) ============
CREATE OR REPLACE FUNCTION public.rider_reject_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_req RECORD; v_other int;
BEGIN
  SELECT * INTO v_req FROM public.rider_order_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF v_req.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_responded'); END IF;

  UPDATE public.rider_order_requests SET status = 'rejected', responded_at = now() WHERE id = p_request_id;
  UPDATE public.riders SET rejected_count = COALESCE(rejected_count,0) + 1 WHERE id = v_req.rider_id;

  -- If no other pending broadcast for this order, trigger next batch
  SELECT count(*) INTO v_other FROM public.rider_order_requests
   WHERE online_order_id = v_req.online_order_id AND status = 'pending' AND expires_at > now();
  IF v_other = 0 THEN
    PERFORM public.rider_dispatch_next(v_req.online_order_id);
  END IF;
  RETURN jsonb_build_object('ok', true);
END $$;

-- ============ 5. Dynamic demand surge ============
CREATE OR REPLACE FUNCTION public.compute_demand_surge(p_restaurant_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_active int; v_available int; v_ratio numeric; v_mult numeric := 1;
BEGIN
  SELECT count(*) INTO v_active FROM public.online_orders
   WHERE status IN ('confirmed','preparing','ready','picked_up','on_the_way')
     AND (p_restaurant_id IS NULL OR restaurant_id = p_restaurant_id);

  SELECT count(*) INTO v_available FROM public.riders
   WHERE is_online = true AND is_active = true AND verification_status = 'approved'
     AND COALESCE(last_ping_at, location_updated_at, now()) > now() - interval '3 minutes';

  IF v_available = 0 THEN
    RETURN jsonb_build_object('multiplier', 2.0, 'ratio', NULL, 'active', v_active, 'available', 0, 'reason', 'no_riders');
  END IF;

  v_ratio := v_active::numeric / v_available::numeric;
  v_mult := CASE
    WHEN v_ratio < 1.2 THEN 1.0
    WHEN v_ratio < 1.5 THEN 1.2
    WHEN v_ratio < 2.0 THEN 1.5
    ELSE 2.0
  END;
  RETURN jsonb_build_object('multiplier', v_mult, 'ratio', round(v_ratio,2), 'active', v_active, 'available', v_available);
END $$;

-- ============ 6. Combined surge (lunch / dinner / night / rain / festival / demand) ============
CREATE OR REPLACE FUNCTION public.compute_surge_multiplier(p_restaurant_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s RECORD; v_now_dhaka timestamptz := (now() AT TIME ZONE 'Asia/Dhaka');
  v_hour int; v_time time; v_mult numeric := 1; v_reasons text[] := '{}';
  v_lunch boolean := false; v_dinner boolean := false; v_night boolean := false;
  v_demand jsonb; v_demand_mult numeric := 1;
BEGIN
  SELECT * INTO s FROM public.platform_settings WHERE id = 1;
  IF s IS NULL THEN
    RETURN jsonb_build_object('multiplier', 1.0, 'reasons', '{}'::text[]);
  END IF;

  v_hour := EXTRACT(HOUR FROM v_now_dhaka)::int;
  v_time := v_now_dhaka::time;

  IF s.peak_hour_enabled THEN
    v_lunch := v_time >= s.peak_lunch_start AND v_time <= s.peak_lunch_end;
    v_dinner := v_time >= s.peak_dinner_start AND v_time <= s.peak_dinner_end;
    IF v_lunch THEN
      v_mult := GREATEST(v_mult, COALESCE(s.peak_surge_multiplier, 1.2));
      v_reasons := array_append(v_reasons, 'lunch_peak');
    END IF;
    IF v_dinner THEN
      v_mult := GREATEST(v_mult, COALESCE(s.peak_surge_multiplier, 1.2));
      v_reasons := array_append(v_reasons, 'dinner_peak');
    END IF;
  END IF;

  IF s.night_surcharge_enabled THEN
    v_night := CASE WHEN s.night_start_hour <= s.night_end_hour
                    THEN v_hour >= s.night_start_hour AND v_hour < s.night_end_hour
                    ELSE v_hour >= s.night_start_hour OR  v_hour < s.night_end_hour END;
    IF v_night THEN
      v_mult := GREATEST(v_mult, COALESCE(s.night_surcharge_multiplier, 1.2));
      v_reasons := array_append(v_reasons, 'night');
    END IF;
  END IF;

  IF s.rain_surcharge_enabled AND s.is_raining_now THEN
    v_mult := GREATEST(v_mult, COALESCE(s.rain_surcharge_multiplier, 1.3));
    v_reasons := array_append(v_reasons, 'rain');
  END IF;

  IF s.festival_surge_enabled THEN
    v_mult := GREATEST(v_mult, COALESCE(s.festival_surge_multiplier, 1.5));
    v_reasons := array_append(v_reasons, 'festival');
  END IF;

  IF s.demand_surge_enabled THEN
    v_demand := public.compute_demand_surge(p_restaurant_id);
    v_demand_mult := COALESCE((v_demand->>'multiplier')::numeric, 1);
    IF v_demand_mult > 1 THEN
      v_mult := GREATEST(v_mult, v_demand_mult);
      v_reasons := array_append(v_reasons, 'demand:' || v_demand_mult::text);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'multiplier', round(v_mult, 2),
    'reasons', v_reasons,
    'demand', v_demand
  );
END $$;

-- ============ 7. TSP route optimizer (nearest-neighbor) ============
CREATE OR REPLACE FUNCTION public.optimize_rider_route(p_rider_id uuid)
RETURNS TABLE(seq int, order_id uuid, order_code text, lat numeric, lng numeric, leg_km numeric)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rider RECORD;
  v_cur_lat numeric; v_cur_lng numeric;
  v_seq int := 0;
  v_pick RECORD;
  v_remaining int;
BEGIN
  SELECT current_lat, current_lng INTO v_rider FROM public.riders WHERE id = p_rider_id;
  v_cur_lat := v_rider.current_lat; v_cur_lng := v_rider.current_lng;

  CREATE TEMP TABLE IF NOT EXISTS _tsp_pool ON COMMIT DROP AS
    SELECT o.id, o.order_code, o.customer_lat AS lat, o.customer_lng AS lng
      FROM public.online_orders o
     WHERE o.rider_id = p_rider_id
       AND o.status IN ('ready','picked_up','on_the_way')
       AND o.customer_lat IS NOT NULL AND o.customer_lng IS NOT NULL;
  TRUNCATE _tsp_pool;
  INSERT INTO _tsp_pool
    SELECT o.id, o.order_code, o.customer_lat, o.customer_lng
      FROM public.online_orders o
     WHERE o.rider_id = p_rider_id
       AND o.status IN ('ready','picked_up','on_the_way')
       AND o.customer_lat IS NOT NULL AND o.customer_lng IS NOT NULL;

  SELECT count(*) INTO v_remaining FROM _tsp_pool;
  WHILE v_remaining > 0 LOOP
    SELECT p.*,
           CASE WHEN v_cur_lat IS NOT NULL
                THEN public._haversine_km(v_cur_lat::float8, v_cur_lng::float8, p.lat::float8, p.lng::float8)
                ELSE 0 END AS d
      INTO v_pick
      FROM _tsp_pool p
     ORDER BY d ASC NULLS LAST LIMIT 1;
    v_seq := v_seq + 1;
    seq := v_seq; order_id := v_pick.id; order_code := v_pick.order_code;
    lat := v_pick.lat; lng := v_pick.lng; leg_km := round(COALESCE(v_pick.d,0)::numeric, 2);
    RETURN NEXT;
    v_cur_lat := v_pick.lat; v_cur_lng := v_pick.lng;
    DELETE FROM _tsp_pool WHERE id = v_pick.id;
    v_remaining := v_remaining - 1;
  END LOOP;
  RETURN;
END $$;

-- ============ 8. Batch assign (same-zone clustering) ============
CREATE OR REPLACE FUNCTION public.batch_assign_orders(p_rider_id uuid, p_order_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rider RECORD; v_max_conc int; v_batch_id uuid := gen_random_uuid();
  v_seq int := 0; v_rec RECORD; v_count int;
BEGIN
  SELECT * INTO v_rider FROM public.riders WHERE id = p_rider_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'rider_not_found'); END IF;
  IF v_rider.is_online = false THEN RETURN jsonb_build_object('ok', false, 'reason', 'rider_offline'); END IF;

  SELECT COALESCE(rider_max_concurrent,3) INTO v_max_conc FROM public.platform_settings WHERE id = 1;
  IF array_length(p_order_ids,1) > GREATEST(v_max_conc, COALESCE(v_rider.max_concurrent,3)) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'too_many', 'max', v_max_conc);
  END IF;

  -- Validate orders are unassigned & deliverable
  IF EXISTS (SELECT 1 FROM public.online_orders
              WHERE id = ANY(p_order_ids)
                AND (rider_id IS NOT NULL OR status NOT IN ('confirmed','preparing','ready'))) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_orders');
  END IF;

  -- Assign by nearest-neighbor sequence using rider current location as start
  CREATE TEMP TABLE IF NOT EXISTS _batch_pool ON COMMIT DROP AS
    SELECT id, customer_lat AS lat, customer_lng AS lng FROM public.online_orders WHERE 1=0;
  TRUNCATE _batch_pool;
  INSERT INTO _batch_pool SELECT id, customer_lat, customer_lng FROM public.online_orders WHERE id = ANY(p_order_ids);

  DECLARE
    v_cur_lat numeric := v_rider.current_lat;
    v_cur_lng numeric := v_rider.current_lng;
    v_pick RECORD;
  BEGIN
    LOOP
      SELECT p.id, p.lat, p.lng,
             CASE WHEN v_cur_lat IS NOT NULL AND p.lat IS NOT NULL
                  THEN public._haversine_km(v_cur_lat::float8, v_cur_lng::float8, p.lat::float8, p.lng::float8)
                  ELSE 0 END AS d
        INTO v_pick FROM _batch_pool p ORDER BY d ASC NULLS LAST LIMIT 1;
      EXIT WHEN v_pick.id IS NULL;
      v_seq := v_seq + 1;
      UPDATE public.online_orders
         SET rider_id = p_rider_id, rider_phone = v_rider.phone,
             rider_assigned_at = now(), batch_id = v_batch_id, batch_sequence = v_seq,
             updated_at = now()
       WHERE id = v_pick.id;
      v_cur_lat := v_pick.lat; v_cur_lng := v_pick.lng;
      DELETE FROM _batch_pool WHERE id = v_pick.id;
    END LOOP;
  END;

  SELECT count(*) INTO v_count FROM public.online_orders WHERE batch_id = v_batch_id;
  RETURN jsonb_build_object('ok', true, 'batch_id', v_batch_id, 'assigned', v_count);
END $$;

GRANT EXECUTE ON FUNCTION public.compute_rider_score(uuid, numeric, numeric) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rider_reject_request(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.compute_demand_surge(uuid) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.compute_surge_multiplier(uuid) TO authenticated, anon, service_role;
GRANT EXECUTE ON FUNCTION public.optimize_rider_route(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.batch_assign_orders(uuid, uuid[]) TO authenticated, service_role;
