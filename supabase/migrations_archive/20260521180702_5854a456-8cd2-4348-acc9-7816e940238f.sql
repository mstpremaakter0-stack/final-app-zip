
-- ============ Pixel events log ============
CREATE TABLE IF NOT EXISTS public.pixel_events_log (
  id BIGSERIAL PRIMARY KEY,
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_phone TEXT,
  event_name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'browser',
  status TEXT NOT NULL DEFAULT 'success',
  value_bdt NUMERIC(12,2),
  event_data JSONB DEFAULT '{}'::jsonb,
  page_url TEXT,
  fired_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pixel_events_restaurant ON public.pixel_events_log(restaurant_id, fired_at DESC);
CREATE INDEX IF NOT EXISTS idx_pixel_events_name ON public.pixel_events_log(event_name, fired_at DESC);

ALTER TABLE public.pixel_events_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone can insert pixel events"
ON public.pixel_events_log FOR INSERT TO anon, authenticated
WITH CHECK (true);

CREATE POLICY "super admin can view pixel events"
ON public.pixel_events_log FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "owner can view own restaurant pixel events"
ON public.pixel_events_log FOR SELECT TO authenticated
USING (
  restaurant_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid())
);

-- ============ log_pixel_event RPC ============
CREATE OR REPLACE FUNCTION public.log_pixel_event(
  _restaurant_id UUID,
  _event_name TEXT,
  _customer_phone TEXT DEFAULT NULL,
  _value_bdt NUMERIC DEFAULT NULL,
  _event_data JSONB DEFAULT '{}'::jsonb,
  _source TEXT DEFAULT 'browser',
  _page_url TEXT DEFAULT NULL
) RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE _id BIGINT;
BEGIN
  INSERT INTO public.pixel_events_log(restaurant_id, event_name, customer_phone, value_bdt, event_data, source, page_url, status)
  VALUES (_restaurant_id, _event_name, _customer_phone, _value_bdt, COALESCE(_event_data,'{}'::jsonb), COALESCE(_source,'browser'), _page_url, 'success')
  RETURNING id INTO _id;
  RETURN _id;
END $$;
GRANT EXECUTE ON FUNCTION public.log_pixel_event(UUID, TEXT, TEXT, NUMERIC, JSONB, TEXT, TEXT) TO anon, authenticated;

-- ============ Refund complaint history ============
CREATE TABLE IF NOT EXISTS public.refund_complaint_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE,
  online_order_id UUID,
  customer_phone TEXT,
  complaint_type TEXT NOT NULL,
  refund_percent INT NOT NULL DEFAULT 0,
  coupon_bdt NUMERIC(10,2) DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_refund_complaints_restaurant ON public.refund_complaint_history(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refund_complaints_customer ON public.refund_complaint_history(customer_phone, created_at DESC);

ALTER TABLE public.refund_complaint_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "super admin manage refund complaints"
ON public.refund_complaint_history FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- ============ Smart refund decision ============
CREATE OR REPLACE FUNCTION public.decide_smart_refund(
  _order_id UUID,
  _complaint_type TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_quality_prior_count INT := 0;
  v_minutes_late INT := 0;
  v_refund_pct INT := 0;
  v_coupon NUMERIC := 0;
  v_require_photo BOOLEAN := false;
  v_action TEXT := 'auto';
  v_reason TEXT := '';
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = _order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;

  -- Count prior food-quality complaints for this restaurant in last 90 days
  SELECT COUNT(*) INTO v_quality_prior_count
  FROM public.refund_complaint_history
  WHERE restaurant_id = v_order.restaurant_id
    AND complaint_type = 'quality'
    AND created_at > now() - INTERVAL '90 days';

  -- Compute lateness if ETA / delivered_at present
  BEGIN
    v_minutes_late := GREATEST(0,
      EXTRACT(EPOCH FROM (COALESCE(v_order.delivered_at, now()) - v_order.expected_delivery_at))/60
    )::INT;
  EXCEPTION WHEN OTHERS THEN v_minutes_late := 0; END;

  IF _complaint_type = 'wrong_item' THEN
    v_refund_pct := 100; v_coupon := 50; v_require_photo := true;
    v_reason := 'Wrong item: 100% refund + ৳50 goodwill coupon (photo required).';
  ELSIF _complaint_type = 'missing_item' THEN
    v_refund_pct := 30; -- partial; admin can edit exact missing item price
    v_reason := 'Missing item: partial refund (~30%). Adjust to exact missing item price before approving.';
  ELSIF _complaint_type = 'quality' THEN
    v_require_photo := true;
    IF v_quality_prior_count = 0 THEN
      v_refund_pct := 50;
      v_reason := '1st quality complaint in 90d → 50% refund.';
    ELSIF v_quality_prior_count = 1 THEN
      v_refund_pct := 100;
      v_reason := '2nd quality complaint in 90d → 100% refund.';
    ELSE
      v_refund_pct := 100; v_action := 'warn_restaurant';
      v_reason := '3+ quality complaints in 90d → 100% refund + restaurant warning.';
    END IF;
  ELSIF _complaint_type = 'late_delivery' THEN
    IF v_minutes_late > 30 THEN
      v_refund_pct := 0; v_coupon := 30;
      v_reason := 'ETA breached by '||v_minutes_late||'m → auto ৳30 coupon.';
    ELSE
      v_refund_pct := 0;
      v_reason := 'Within ETA tolerance — no refund.';
    END IF;
  ELSIF _complaint_type = 'not_received' THEN
    v_refund_pct := 100; v_action := 'gps_check';
    v_reason := 'Order not received: verify rider GPS + OTP. If rider absent → full refund + rider penalty.';
  ELSE
    -- Fallback: use status-based rule
    IF v_order.status = 'pending' THEN v_refund_pct := 100;
    ELSIF v_order.status IN ('confirmed','preparing') THEN v_refund_pct := 75;
    ELSIF v_order.status IN ('ready','picked_up') THEN v_refund_pct := 50;
    ELSE v_refund_pct := 0;
    END IF;
    v_reason := 'Standard cancellation rule applied.';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'refund_percent', v_refund_pct,
    'coupon_bdt', v_coupon,
    'require_photo', v_require_photo,
    'action', v_action,
    'minutes_late', v_minutes_late,
    'prior_quality_complaints', v_quality_prior_count,
    'reason', v_reason,
    'order_total', v_order.total_amount,
    'estimated_refund_bdt', ROUND(COALESCE(v_order.total_amount,0) * v_refund_pct / 100.0, 2)
  );
END $$;
GRANT EXECUTE ON FUNCTION public.decide_smart_refund(UUID, TEXT) TO authenticated;
