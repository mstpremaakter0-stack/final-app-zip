-- Surcharge columns
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS night_surcharge_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS night_start_hour smallint NOT NULL DEFAULT 22,
  ADD COLUMN IF NOT EXISTS night_end_hour smallint NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS night_surcharge_multiplier numeric NOT NULL DEFAULT 1.2,
  ADD COLUMN IF NOT EXISTS night_rider_bonus numeric(10,2) NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS rain_surcharge_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS rain_surcharge_multiplier numeric NOT NULL DEFAULT 1.3,
  ADD COLUMN IF NOT EXISTS rain_rider_bonus numeric(10,2) NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS is_raining_now boolean NOT NULL DEFAULT false;

-- Surcharge helper
CREATE OR REPLACE FUNCTION public.compute_delivery_surcharges(p_base_charge numeric, p_base_payout numeric)
RETURNS TABLE(final_charge numeric, final_payout numeric, surcharge_label text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s RECORD; v_charge numeric := COALESCE(p_base_charge,0); v_payout numeric := COALESCE(p_base_payout,0);
  v_label text := ''; v_hour int; v_is_night boolean := false;
BEGIN
  SELECT * INTO s FROM platform_settings WHERE id = 1;
  IF s IS NULL THEN RETURN QUERY SELECT v_charge, v_payout, ''::text; RETURN; END IF;

  v_hour := EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int;

  IF s.night_surcharge_enabled THEN
    v_is_night := CASE
      WHEN s.night_start_hour <= s.night_end_hour
        THEN v_hour >= s.night_start_hour AND v_hour < s.night_end_hour
      ELSE v_hour >= s.night_start_hour OR v_hour < s.night_end_hour
    END;
  END IF;

  IF v_is_night THEN
    v_charge := v_charge * COALESCE(s.night_surcharge_multiplier, 1);
    v_payout := v_payout + COALESCE(s.night_rider_bonus, 0);
    v_label := 'night';
  END IF;
  IF s.rain_surcharge_enabled AND s.is_raining_now THEN
    v_charge := v_charge * COALESCE(s.rain_surcharge_multiplier, 1);
    v_payout := v_payout + COALESCE(s.rain_rider_bonus, 0);
    v_label := v_label || CASE WHEN v_label = '' THEN '' ELSE '+' END || 'rain';
  END IF;

  RETURN QUERY SELECT round(v_charge::numeric,2), round(v_payout::numeric,2), v_label;
END;
$$;
GRANT EXECUTE ON FUNCTION public.compute_delivery_surcharges(numeric, numeric) TO authenticated;

-- Patch rider_accept_request to apply surcharges
CREATE OR REPLACE FUNCTION public.rider_accept_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD; v_order RECORD; v_rider RECORD; v_rest RECORD;
  v_first_km numeric; v_first_fee numeric; v_per_km numeric; v_min_fee numeric; v_max_conc int;
  v_dist_r2rest numeric; v_dist_rest2cust numeric; v_total_km numeric; v_charge numeric;
  v_payout numeric; v_active_cnt int; v_last_deliv timestamptz; v_surch RECORD;
  v_base_payout numeric;
BEGIN
  SELECT * INTO v_req FROM rider_order_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','request_not_found'); END IF;
  IF v_req.status <> 'pending' THEN RETURN jsonb_build_object('ok',false,'reason','already_responded'); END IF;
  IF v_req.expires_at <= now() THEN RETURN jsonb_build_object('ok',false,'reason','expired'); END IF;

  SELECT * INTO v_order FROM online_orders WHERE id = v_req.online_order_id FOR UPDATE;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','already_assigned'); END IF;

  SELECT * INTO v_rider FROM riders WHERE id = v_req.rider_id;
  IF NOT FOUND OR v_rider.is_online = false THEN
    RETURN jsonb_build_object('ok',false,'reason','rider_offline');
  END IF;

  SELECT max(delivered_at) INTO v_last_deliv FROM online_orders
   WHERE rider_id = v_rider.id AND status = 'delivered' AND delivered_at IS NOT NULL;
  IF v_last_deliv IS NOT NULL AND v_last_deliv > now() - interval '5 minutes' THEN
    RETURN jsonb_build_object('ok',false,'reason','cooldown',
      'message','শেষ ডেলিভারির পর ৫ মিনিট অপেক্ষা করুন',
      'wait_seconds', extract(epoch from (v_last_deliv + interval '5 minutes' - now()))::int);
  END IF;

  SELECT COALESCE(rider_max_concurrent,2),
         COALESCE(pricing_first_km,3),
         COALESCE(pricing_first_km_flat_fee,40),
         COALESCE(pricing_per_km_after,15),
         COALESCE(online_min_delivery_fee,30),
         COALESCE(rider_commission_per_order,30)
    INTO v_max_conc, v_first_km, v_first_fee, v_per_km, v_min_fee, v_base_payout
    FROM platform_settings WHERE id = 1;

  SELECT count(*) INTO v_active_cnt FROM online_orders
   WHERE rider_id = v_rider.id AND status IN ('ready','picked_up','on_the_way');
  IF v_active_cnt >= COALESCE(v_rider.max_concurrent, v_max_conc) THEN
    RETURN jsonb_build_object('ok',false,'reason','at_capacity',
      'message', format('সর্বোচ্চ %sটি একসাথে accept করা যাবে', COALESCE(v_rider.max_concurrent, v_max_conc)));
  END IF;

  SELECT id, latitude, longitude INTO v_rest FROM restaurants WHERE id = v_order.restaurant_id;
  v_dist_r2rest := COALESCE(public._haversine_km(v_rider.current_lat::float8, v_rider.current_lng::float8,
                                                 v_rest.latitude::float8, v_rest.longitude::float8), 0);
  v_dist_rest2cust := COALESCE(public._haversine_km(v_rest.latitude::float8, v_rest.longitude::float8,
                                                    v_order.customer_lat::float8, v_order.customer_lng::float8), 0);
  v_total_km := v_dist_r2rest + v_dist_rest2cust;

  v_charge := v_first_fee + GREATEST(0, v_total_km - v_first_km) * v_per_km;
  IF v_charge < v_min_fee THEN v_charge := v_min_fee; END IF;
  v_charge := round(v_charge::numeric, 0);

  -- Apply night/rain surcharge
  SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_base_payout);
  v_charge := v_surch.final_charge;
  v_payout := v_surch.final_payout;

  UPDATE rider_order_requests SET status = 'accepted', responded_at = now() WHERE id = p_request_id;

  UPDATE online_orders SET
    rider_id = v_rider.id,
    rider_assigned_at = now(),
    distance_km = round(v_total_km::numeric, 2),
    delivery_charge = v_charge,
    rider_payout = v_payout,
    delivery_fee = COALESCE(delivery_fee, v_charge)
   WHERE id = v_order.id;

  UPDATE rider_order_requests
     SET status = 'expired', responded_at = now()
   WHERE online_order_id = v_order.id AND id <> p_request_id AND status = 'pending';

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'distance_rider_to_restaurant_km', round(v_dist_r2rest::numeric, 2),
    'distance_restaurant_to_customer_km', round(v_dist_rest2cust::numeric, 2),
    'total_km', round(v_total_km::numeric, 2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout,
    'surcharge', v_surch.surcharge_label
  );
END;
$$;

-- Admin ↔ Rider chat table
CREATE TABLE IF NOT EXISTS public.admin_rider_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('admin','rider')),
  sender_user_id uuid NOT NULL,
  body text NOT NULL,
  read_by_admin boolean NOT NULL DEFAULT false,
  read_by_rider boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_arm_rider_created ON public.admin_rider_messages(rider_id, created_at DESC);
ALTER TABLE public.admin_rider_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin all rider messages" ON public.admin_rider_messages;
CREATE POLICY "Admin all rider messages" ON public.admin_rider_messages
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

DROP POLICY IF EXISTS "Rider own messages" ON public.admin_rider_messages;
CREATE POLICY "Rider own messages" ON public.admin_rider_messages
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admin send rider messages" ON public.admin_rider_messages;
CREATE POLICY "Admin send rider messages" ON public.admin_rider_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    AND sender_role = 'admin' AND sender_user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Rider send own messages" ON public.admin_rider_messages;
CREATE POLICY "Rider send own messages" ON public.admin_rider_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_role = 'rider' AND sender_user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Mark read by self" ON public.admin_rider_messages;
CREATE POLICY "Mark read by self" ON public.admin_rider_messages
  FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
  );

ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_rider_messages;
ALTER TABLE public.admin_rider_messages REPLICA IDENTITY FULL;