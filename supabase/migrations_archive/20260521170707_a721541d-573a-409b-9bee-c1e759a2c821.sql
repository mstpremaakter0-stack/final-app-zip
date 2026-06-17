
ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS score int NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze','silver','gold','diamond')),
  ADD COLUMN IF NOT EXISTS auto_status text NOT NULL DEFAULT 'active' CHECK (auto_status IN ('active','warning','suspended','banned')),
  ADD COLUMN IF NOT EXISTS peak_bonus_earned numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quest_bonus_earned numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS complaints_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS no_show_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS on_time_count int NOT NULL DEFAULT 0;

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS fraud_flags jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS expected_eta_minutes int,
  ADD COLUMN IF NOT EXISTS actual_delivery_minutes int,
  ADD COLUMN IF NOT EXISTS delivered_lat numeric,
  ADD COLUMN IF NOT EXISTS delivered_lng numeric;

CREATE TABLE IF NOT EXISTS public.rider_score_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.online_orders(id) ON DELETE SET NULL,
  event_type text NOT NULL, points int NOT NULL, reason text, resulting_score int,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rider_score_events_rider ON public.rider_score_events(rider_id, created_at DESC);
ALTER TABLE public.rider_score_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Rider views own score events" ON public.rider_score_events;
CREATE POLICY "Rider views own score events" ON public.rider_score_events FOR SELECT TO authenticated
  USING (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid())
         OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "Admin manages score events" ON public.rider_score_events;
CREATE POLICY "Admin manages score events" ON public.rider_score_events FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.rider_peak_bonus_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.online_orders(id) ON DELETE CASCADE,
  peak_window text NOT NULL, amount numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(order_id)
);
ALTER TABLE public.rider_peak_bonus_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Rider views own peak bonus" ON public.rider_peak_bonus_log;
CREATE POLICY "Rider views own peak bonus" ON public.rider_peak_bonus_log FOR SELECT TO authenticated
  USING (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid())
         OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.rider_quest_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  quest_day date NOT NULL, tier int NOT NULL, deliveries int NOT NULL, amount numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(rider_id, quest_day, tier)
);
ALTER TABLE public.rider_quest_progress ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Rider views own quests" ON public.rider_quest_progress;
CREATE POLICY "Rider views own quests" ON public.rider_quest_progress FOR SELECT TO authenticated
  USING (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid())
         OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.fraud_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid REFERENCES public.riders(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.online_orders(id) ON DELETE SET NULL,
  alert_type text NOT NULL,
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved boolean NOT NULL DEFAULT false, resolved_at timestamptz, notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fraud_alerts_rider ON public.fraud_alerts(rider_id, created_at DESC);
ALTER TABLE public.fraud_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin manages fraud alerts" ON public.fraud_alerts;
CREATE POLICY "Admin manages fraud alerts" ON public.fraud_alerts FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
DROP POLICY IF EXISTS "Rider views own alerts" ON public.fraud_alerts;
CREATE POLICY "Rider views own alerts" ON public.fraud_alerts FOR SELECT TO authenticated
  USING (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.rider_recompute_tier(p_rider_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_score int; v_top_threshold numeric; v_tier text;
BEGIN
  SELECT score INTO v_score FROM public.riders WHERE id = p_rider_id;
  IF v_score IS NULL THEN RETURN 'bronze'; END IF;
  SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY score) INTO v_top_threshold
    FROM public.riders WHERE is_active = true AND verification_status = 'approved';
  IF v_top_threshold IS NOT NULL AND v_score >= v_top_threshold AND v_score >= 81 THEN v_tier := 'diamond';
  ELSIF v_score >= 81 THEN v_tier := 'gold';
  ELSIF v_score >= 61 THEN v_tier := 'silver';
  ELSE v_tier := 'bronze'; END IF;
  UPDATE public.riders SET tier = v_tier WHERE id = p_rider_id;
  RETURN v_tier;
END $$;

CREATE OR REPLACE FUNCTION public.apply_rider_score_event(
  p_rider_id uuid, p_event_type text, p_points int,
  p_order_id uuid DEFAULT NULL, p_reason text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_new_score int; v_status text;
BEGIN
  UPDATE public.riders
     SET score = LEAST(100, GREATEST(0, COALESCE(score,100) + p_points)),
         complaints_count = complaints_count + CASE WHEN p_event_type='complaint' THEN 1 ELSE 0 END,
         no_show_count    = no_show_count    + CASE WHEN p_event_type='no_show'   THEN 1 ELSE 0 END,
         on_time_count    = on_time_count    + CASE WHEN p_event_type='on_time'   THEN 1 ELSE 0 END,
         updated_at = now()
   WHERE id = p_rider_id RETURNING score INTO v_new_score;
  IF v_new_score IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'rider_not_found'); END IF;
  v_status := CASE WHEN v_new_score < 20 THEN 'banned'
                   WHEN v_new_score < 40 THEN 'suspended'
                   WHEN v_new_score < 60 THEN 'warning'
                   ELSE 'active' END;
  UPDATE public.riders
     SET auto_status = v_status,
         is_active = CASE WHEN v_status IN ('banned','suspended') THEN false ELSE is_active END,
         is_online = CASE WHEN v_status IN ('banned','suspended') THEN false ELSE is_online END
   WHERE id = p_rider_id;
  PERFORM public.rider_recompute_tier(p_rider_id);
  INSERT INTO public.rider_score_events (rider_id, order_id, event_type, points, reason, resulting_score)
  VALUES (p_rider_id, p_order_id, p_event_type, p_points, p_reason, v_new_score);
  RETURN jsonb_build_object('ok', true, 'new_score', v_new_score, 'status', v_status);
END $$;

CREATE OR REPLACE FUNCTION public.claim_peak_bonus(p_rider_id uuid, p_order_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_hour int; v_amount numeric := 0; v_win text;
BEGIN
  IF EXISTS (SELECT 1 FROM public.rider_peak_bonus_log WHERE order_id = p_order_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_claimed');
  END IF;
  v_hour := EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int;
  IF v_hour >= 8 AND v_hour < 10 THEN v_amount := 20; v_win := 'morning';
  ELSIF v_hour >= 12 AND v_hour < 14 THEN v_amount := 30; v_win := 'lunch';
  ELSIF v_hour >= 20 AND v_hour < 22 THEN v_amount := 25; v_win := 'evening';
  ELSE RETURN jsonb_build_object('ok', false, 'reason', 'no_peak'); END IF;
  INSERT INTO public.rider_peak_bonus_log (rider_id, order_id, peak_window, amount)
  VALUES (p_rider_id, p_order_id, v_win, v_amount);
  UPDATE public.riders
     SET peak_bonus_earned = peak_bonus_earned + v_amount,
         total_earnings = total_earnings + v_amount
   WHERE id = p_rider_id;
  RETURN jsonb_build_object('ok', true, 'amount', v_amount, 'window', v_win);
END $$;

CREATE OR REPLACE FUNCTION public.claim_quest_bonus(p_rider_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
        v_today_start timestamptz := (v_today::timestamp AT TIME ZONE 'Asia/Dhaka');
        v_count int; v_tier int; v_amount numeric; v_awarded jsonb := '[]'::jsonb;
BEGIN
  SELECT count(*) INTO v_count FROM public.online_orders
   WHERE rider_id = p_rider_id AND status = 'delivered' AND delivered_at >= v_today_start;
  FOR v_tier, v_amount IN VALUES (5, 100::numeric), (10, 250::numeric), (20, 600::numeric) LOOP
    IF v_count >= v_tier
       AND NOT EXISTS (SELECT 1 FROM public.rider_quest_progress
                        WHERE rider_id = p_rider_id AND quest_day = v_today AND tier = v_tier) THEN
      INSERT INTO public.rider_quest_progress (rider_id, quest_day, tier, deliveries, amount)
      VALUES (p_rider_id, v_today, v_tier, v_count, v_amount);
      UPDATE public.riders SET quest_bonus_earned = quest_bonus_earned + v_amount,
                                total_earnings = total_earnings + v_amount
       WHERE id = p_rider_id;
      v_awarded := v_awarded || jsonb_build_object('tier', v_tier, 'amount', v_amount);
    END IF;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'today_deliveries', v_count, 'awarded', v_awarded);
END $$;

CREATE OR REPLACE FUNCTION public.rider_secure_deliver(
  p_order_id uuid, p_otp text, p_lat numeric, p_lng numeric,
  p_proof_url text DEFAULT NULL, p_cod_collected numeric DEFAULT 0, p_tip numeric DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order RECORD; v_rider RECORD; v_dist_m numeric; v_minutes numeric;
        v_pickup_to_now_min numeric; v_pickup_to_cust_km numeric;
        v_speed_kmh numeric; v_flags jsonb := '[]'::jsonb;
        v_was_on_time boolean := true; v_score_delta int := 0;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found'); END IF;
  IF v_order.status = 'delivered' THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_delivered'); END IF;
  SELECT * INTO v_rider FROM public.riders WHERE id = v_order.rider_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'no_rider'); END IF;

  IF COALESCE(v_order.delivery_otp,'') <> '' AND TRIM(COALESCE(p_otp,'')) <> TRIM(v_order.delivery_otp) THEN
    INSERT INTO public.fraud_alerts (rider_id, order_id, alert_type, severity, details)
    VALUES (v_rider.id, v_order.id, 'otp_mismatch', 'high',
            jsonb_build_object('provided_masked', LEFT(COALESCE(p_otp,''),1)||'***'));
    RETURN jsonb_build_object('ok', false, 'reason', 'otp_mismatch',
            'message','❌ ভুল OTP — কাস্টমারের কাছ থেকে সঠিক ৪-ডিজিট কোড নিন');
  END IF;

  IF v_order.customer_lat IS NOT NULL AND v_order.customer_lng IS NOT NULL
     AND p_lat IS NOT NULL AND p_lng IS NOT NULL THEN
    v_dist_m := public._haversine_km(v_order.customer_lat::float8, v_order.customer_lng::float8,
                                     p_lat::float8, p_lng::float8) * 1000;
    IF v_dist_m > 300 THEN
      v_flags := v_flags || jsonb_build_object('type','gps_mismatch','distance_m', round(v_dist_m,1));
      INSERT INTO public.fraud_alerts (rider_id, order_id, alert_type, severity, details)
      VALUES (v_rider.id, v_order.id, 'gps_mismatch',
              CASE WHEN v_dist_m > 1000 THEN 'critical' WHEN v_dist_m > 500 THEN 'high' ELSE 'medium' END,
              jsonb_build_object('distance_m', round(v_dist_m,1),
                                 'claimed_lat', p_lat, 'claimed_lng', p_lng,
                                 'customer_lat', v_order.customer_lat, 'customer_lng', v_order.customer_lng));
      IF v_dist_m > 1000 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'gps_too_far',
          'message', format('❌ আপনি customer এর %s m দূরে — কাছাকাছি গিয়ে আবার try করুন', round(v_dist_m,0)),
          'distance_m', round(v_dist_m,0));
      END IF;
    END IF;
  END IF;

  IF v_order.picked_up_at IS NOT NULL THEN
    v_pickup_to_now_min := EXTRACT(EPOCH FROM (now() - v_order.picked_up_at))/60.0;
    v_pickup_to_cust_km := COALESCE(v_order.distance_km, 0);
    IF v_pickup_to_now_min > 0 AND v_pickup_to_cust_km > 0 THEN
      v_speed_kmh := (v_pickup_to_cust_km / v_pickup_to_now_min) * 60;
      IF v_speed_kmh > 80 THEN
        v_flags := v_flags || jsonb_build_object('type','impossible_speed','speed_kmh', round(v_speed_kmh,1));
        INSERT INTO public.fraud_alerts (rider_id, order_id, alert_type, severity, details)
        VALUES (v_rider.id, v_order.id, 'impossible_speed', 'critical',
                jsonb_build_object('speed_kmh', round(v_speed_kmh,1), 'km', v_pickup_to_cust_km, 'minutes', round(v_pickup_to_now_min,1)));
      END IF;
    END IF;
  END IF;

  IF p_proof_url IS NULL OR p_proof_url = '' THEN
    v_flags := v_flags || jsonb_build_object('type','no_photo_proof');
  END IF;

  IF v_order.expected_eta_minutes IS NOT NULL AND v_order.rider_assigned_at IS NOT NULL THEN
    v_minutes := EXTRACT(EPOCH FROM (now() - v_order.rider_assigned_at))/60.0;
    v_was_on_time := v_minutes <= v_order.expected_eta_minutes;
  END IF;

  UPDATE public.online_orders SET
    status = 'delivered', delivered_at = now(),
    delivered_lat = p_lat, delivered_lng = p_lng,
    delivery_proof_url = COALESCE(p_proof_url, delivery_proof_url),
    fraud_flags = v_flags,
    actual_delivery_minutes = CASE WHEN v_order.rider_assigned_at IS NOT NULL
                                   THEN EXTRACT(EPOCH FROM (now() - v_order.rider_assigned_at))/60.0
                                   ELSE NULL END,
    payment_received = true, updated_at = now()
  WHERE id = p_order_id;

  IF v_was_on_time THEN
    v_score_delta := 5;
    PERFORM public.apply_rider_score_event(v_rider.id, 'on_time', 5, p_order_id, 'On-time delivery');
  ELSE
    v_score_delta := -5;
    PERFORM public.apply_rider_score_event(v_rider.id, 'late', -5, p_order_id, 'Late delivery');
  END IF;

  PERFORM public.claim_peak_bonus(v_rider.id, p_order_id);
  PERFORM public.claim_quest_bonus(v_rider.id);

  RETURN jsonb_build_object('ok', true, 'on_time', v_was_on_time, 'flags', v_flags,
                            'score_delta', v_score_delta, 'distance_to_customer_m', round(COALESCE(v_dist_m,0),1));
END $$;

CREATE OR REPLACE FUNCTION public.detect_fake_delivery_pattern(p_rider_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.fraud_alerts
   WHERE rider_id = p_rider_id AND created_at >= now() - interval '7 days';
  IF v_count >= 3 THEN
    INSERT INTO public.fraud_alerts (rider_id, alert_type, severity, details)
    VALUES (p_rider_id, 'pattern_repeat', 'critical',
            jsonb_build_object('alerts_7d', v_count, 'note','Repeated fraud pattern — auto suspended'));
    PERFORM public.apply_rider_score_event(p_rider_id, 'pattern_fraud', -30, NULL, 'Repeated fraud pattern');
  END IF;
  RETURN jsonb_build_object('ok', true, 'alerts_7d', v_count);
END $$;

-- rating trigger lives on online_order_reviews
CREATE OR REPLACE FUNCTION public.tg_review_rider_score()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rider uuid;
BEGIN
  IF NEW.rider_rating IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.rider_rating IS NOT DISTINCT FROM NEW.rider_rating THEN RETURN NEW; END IF;
  SELECT rider_id INTO v_rider FROM public.online_orders WHERE id = NEW.online_order_id;
  IF v_rider IS NULL THEN RETURN NEW; END IF;
  IF NEW.rider_rating = 5 THEN
    PERFORM public.apply_rider_score_event(v_rider, '5_star', 3, NEW.online_order_id, '5★ rating');
  ELSIF NEW.rider_rating <= 2 THEN
    PERFORM public.apply_rider_score_event(v_rider, 'low_rating', -3, NEW.online_order_id, format('%s★ low rating', NEW.rider_rating));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_review_rider_score ON public.online_order_reviews;
CREATE TRIGGER trg_review_rider_score
  AFTER INSERT OR UPDATE OF rider_rating ON public.online_order_reviews
  FOR EACH ROW EXECUTE FUNCTION public.tg_review_rider_score();

CREATE OR REPLACE FUNCTION public.tg_complaint_score()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rider uuid;
BEGIN
  IF NEW.order_id IS NULL THEN RETURN NEW; END IF;
  SELECT rider_id INTO v_rider FROM public.online_orders WHERE id = NEW.order_id;
  IF v_rider IS NOT NULL THEN
    PERFORM public.apply_rider_score_event(v_rider, 'complaint', -10, NEW.order_id, COALESCE(NEW.reason,'Customer complaint'));
    PERFORM public.detect_fake_delivery_pattern(v_rider);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_complaint_score ON public.customer_complaints;
CREATE TRIGGER trg_complaint_score AFTER INSERT ON public.customer_complaints
  FOR EACH ROW EXECUTE FUNCTION public.tg_complaint_score();

CREATE OR REPLACE FUNCTION public.tg_request_accept_score()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'accepted' AND COALESCE(OLD.status,'') <> 'accepted' THEN
    PERFORM public.apply_rider_score_event(NEW.rider_id, 'accept', 1, NEW.online_order_id, 'Order accepted');
  ELSIF NEW.status = 'rejected' AND COALESCE(OLD.status,'') <> 'rejected' THEN
    PERFORM public.apply_rider_score_event(NEW.rider_id, 'reject', -3, NEW.online_order_id, 'Order rejected');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_request_accept_score ON public.rider_order_requests;
CREATE TRIGGER trg_request_accept_score AFTER UPDATE OF status ON public.rider_order_requests
  FOR EACH ROW EXECUTE FUNCTION public.tg_request_accept_score();

GRANT EXECUTE ON FUNCTION public.apply_rider_score_event(uuid, text, int, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rider_recompute_tier(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_peak_bonus(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_quest_bonus(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rider_secure_deliver(uuid, text, numeric, numeric, text, numeric, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.detect_fake_delivery_pattern(uuid) TO authenticated, service_role;
