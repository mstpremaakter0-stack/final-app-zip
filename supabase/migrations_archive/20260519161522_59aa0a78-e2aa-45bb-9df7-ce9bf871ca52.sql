
-- ============================================================
-- Phase B: Rider Performance & Rating System
-- ============================================================

-- 1. Extend riders with performance counters & rating
ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS rating numeric(3,2) NOT NULL DEFAULT 5.00,
  ADD COLUMN IF NOT EXISTS total_ratings integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS accepted_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expired_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cancelled_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS late_count integer NOT NULL DEFAULT 0;

-- 2. Extend online_order_reviews with rider rating
ALTER TABLE public.online_order_reviews
  ADD COLUMN IF NOT EXISTS rider_rating integer,
  ADD COLUMN IF NOT EXISTS rider_comment text;

ALTER TABLE public.online_order_reviews
  DROP CONSTRAINT IF EXISTS online_order_reviews_rider_rating_check;
ALTER TABLE public.online_order_reviews
  ADD CONSTRAINT online_order_reviews_rider_rating_check
  CHECK (rider_rating IS NULL OR (rider_rating BETWEEN 1 AND 5));

-- 3. Add late flag to online_orders
ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS was_late boolean NOT NULL DEFAULT false;

-- 4. Trigger: when rider_order_requests status changes, update rider counters
CREATE OR REPLACE FUNCTION public.update_rider_request_counters()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' AND NEW.status <> OLD.status THEN
    IF NEW.status = 'accepted' THEN
      UPDATE riders SET accepted_count = accepted_count + 1 WHERE id = NEW.rider_id;
    ELSIF NEW.status = 'rejected' THEN
      UPDATE riders SET rejected_count = rejected_count + 1 WHERE id = NEW.rider_id;
    ELSIF NEW.status = 'expired' THEN
      UPDATE riders SET expired_count = expired_count + 1 WHERE id = NEW.rider_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rider_request_counters ON public.rider_order_requests;
CREATE TRIGGER trg_rider_request_counters
AFTER UPDATE ON public.rider_order_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_rider_request_counters();

-- 5. Trigger: when online_orders status → cancelled with rider assigned → bump cancellation
-- Also: when delivered, check if was_late
CREATE OR REPLACE FUNCTION public.update_rider_delivery_counters()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_expected_minutes int;
BEGIN
  IF NEW.rider_id IS NULL THEN RETURN NEW; END IF;

  -- Cancellation by rider/owner after assignment
  IF NEW.status = 'cancelled' AND (OLD.status IS DISTINCT FROM 'cancelled') THEN
    UPDATE riders SET cancelled_count = cancelled_count + 1 WHERE id = NEW.rider_id;
  END IF;

  -- Late delivery detection
  IF NEW.status = 'delivered' AND NEW.delivered_at IS NOT NULL
     AND (OLD.status IS DISTINCT FROM 'delivered')
     AND NEW.rider_assigned_at IS NOT NULL THEN
    -- expected = ETA + 10 min buffer (default ETA 30 min if missing)
    v_expected_minutes := COALESCE(NEW.rider_eta_minutes, 30) + 10;
    IF NEW.delivered_at > NEW.rider_assigned_at + (v_expected_minutes || ' minutes')::interval THEN
      NEW.was_late := true;
      UPDATE riders SET late_count = late_count + 1 WHERE id = NEW.rider_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rider_delivery_counters ON public.online_orders;
CREATE TRIGGER trg_rider_delivery_counters
BEFORE UPDATE ON public.online_orders
FOR EACH ROW
WHEN (NEW.rider_id IS NOT NULL)
EXECUTE FUNCTION public.update_rider_delivery_counters();

-- 6. Trigger: when review with rider_rating inserted/updated → recompute rider avg rating
CREATE OR REPLACE FUNCTION public.recompute_rider_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_rider uuid; v_avg numeric; v_cnt int;
BEGIN
  SELECT rider_id INTO v_rider FROM online_orders WHERE id = COALESCE(NEW.online_order_id, OLD.online_order_id);
  IF v_rider IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  SELECT AVG(r.rider_rating)::numeric(3,2), COUNT(*)
    INTO v_avg, v_cnt
    FROM online_order_reviews r
    JOIN online_orders o ON o.id = r.online_order_id
   WHERE o.rider_id = v_rider AND r.rider_rating IS NOT NULL;

  UPDATE riders
     SET rating = COALESCE(v_avg, 5.00),
         total_ratings = COALESCE(v_cnt, 0)
   WHERE id = v_rider;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recompute_rider_rating ON public.online_order_reviews;
CREATE TRIGGER trg_recompute_rider_rating
AFTER INSERT OR UPDATE OR DELETE ON public.online_order_reviews
FOR EACH ROW
EXECUTE FUNCTION public.recompute_rider_rating();

-- 7. Update dispatch to factor in rating + acceptance rate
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

  -- Tiered radius expansion with performance-weighted ordering
  FOR v_radius_tier IN
    SELECT unnest(ARRAY[LEAST(3.0, v_max_radius), LEAST(6.0, v_max_radius), v_max_radius])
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
    ),
    eligible AS (
      SELECT r.id, r.user_id, r.name, r.rating,
             (r.accepted_count + r.rejected_count + r.expired_count) AS total_req,
             r.accepted_count,
             public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                  v_rest.latitude::float8, v_rest.longitude::float8) AS dist_km
        FROM riders r
        LEFT JOIN active_counts ac ON ac.rider_id = r.id
       WHERE r.is_online = true AND r.is_active = true
         AND r.verification_status = 'approved'
         AND r.current_lat IS NOT NULL AND r.current_lng IS NOT NULL
         AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '90 seconds'
         AND COALESCE(r.wallet_balance, 0) >= 0
         AND r.id NOT IN (SELECT rider_id FROM already)
         AND r.id NOT IN (SELECT rider_id FROM recent_deliv)
         AND COALESCE(ac.cnt, 0) < COALESCE(r.max_concurrent, v_max_conc)
         AND public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                  v_rest.latitude::float8, v_rest.longitude::float8) <= v_radius_tier
    )
    SELECT id, user_id, name, dist_km
      INTO v_pick
      FROM eligible
     ORDER BY
       -- distance bucket (every 1km), then rating desc, then acceptance rate desc
       floor(dist_km)::int ASC,
       rating DESC,
       (CASE WHEN total_req = 0 THEN 1.0
             ELSE accepted_count::numeric / total_req::numeric END) DESC,
       dist_km ASC
     LIMIT 1;

    IF v_pick.id IS NOT NULL THEN EXIT; END IF;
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

-- 8. Helper view: rider performance summary
CREATE OR REPLACE VIEW public.rider_performance_summary AS
SELECT
  r.id AS rider_id,
  r.name,
  r.rating,
  r.total_ratings,
  r.total_deliveries,
  r.accepted_count,
  r.rejected_count,
  r.expired_count,
  r.cancelled_count,
  r.late_count,
  CASE
    WHEN (r.accepted_count + r.rejected_count + r.expired_count) = 0 THEN NULL
    ELSE ROUND(100.0 * r.accepted_count / (r.accepted_count + r.rejected_count + r.expired_count), 1)
  END AS acceptance_rate_pct,
  CASE
    WHEN r.total_deliveries = 0 THEN NULL
    ELSE ROUND(100.0 * r.late_count / r.total_deliveries, 1)
  END AS late_rate_pct,
  CASE
    WHEN r.total_deliveries = 0 THEN NULL
    ELSE ROUND(100.0 * r.cancelled_count / (r.cancelled_count + r.total_deliveries), 1)
  END AS cancellation_rate_pct
FROM public.riders r;

GRANT SELECT ON public.rider_performance_summary TO authenticated;
