
-- Owner-controlled survey settings: enabled + custom questions
CREATE TABLE IF NOT EXISTS public.restaurant_survey_settings (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  q1_label text NOT NULL DEFAULT 'খাবারের স্বাদ কেমন ছিল?',
  q2_label text NOT NULL DEFAULT 'সার্ভিস কেমন ছিল?',
  q3_label text NOT NULL DEFAULT 'পরিবেশ (Ambience) কেমন?',
  q4_label text NOT NULL DEFAULT 'মূল্যের তুলনায় মান (Value)?',
  q5_label text NOT NULL DEFAULT 'বন্ধুদের recommend করবেন?',
  reward_high_label text NOT NULL DEFAULT '২০% ছাড় (পরের অর্ডারে)',
  reward_high_discount int NOT NULL DEFAULT 20,
  reward_mid_label text NOT NULL DEFAULT '১৫% ছাড় (পরের অর্ডারে)',
  reward_mid_discount int NOT NULL DEFAULT 15,
  reward_low_label text NOT NULL DEFAULT '১০% ছাড় (পরের অর্ডারে)',
  reward_low_discount int NOT NULL DEFAULT 10,
  free_drink_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurant_survey_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_read_survey_settings" ON public.restaurant_survey_settings FOR SELECT USING (true);
CREATE POLICY "owner_manage_survey_settings" ON public.restaurant_survey_settings FOR ALL
  USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid()));

-- Update RPC to honor enabled flag and use owner-defined reward labels/discounts
CREATE OR REPLACE FUNCTION public.submit_survey_and_issue_coupon(
  _restaurant_id uuid,
  _order_id uuid,
  _device_id text,
  _customer_phone text,
  _q1 int, _q2 int, _q3 int, _q4 int, _q5 int,
  _comment text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_survey_id uuid;
  v_avg numeric;
  v_label text;
  v_discount int;
  v_free text;
  v_code text;
  v_coupon_id uuid;
  v_settings public.restaurant_survey_settings%ROWTYPE;
BEGIN
  SELECT * INTO v_settings FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id;
  IF FOUND AND v_settings.enabled = false THEN
    RETURN jsonb_build_object('success', false, 'error', 'survey_disabled');
  END IF;

  INSERT INTO public.customer_surveys (restaurant_id, order_id, device_id, customer_phone,
    q1_food_rating, q2_service_rating, q3_ambience_rating, q4_value_rating, q5_recommend, comment)
  VALUES (_restaurant_id, _order_id, _device_id, _customer_phone, _q1, _q2, _q3, _q4, _q5, _comment)
  RETURNING id INTO v_survey_id;

  v_avg := (_q1 + _q2 + _q3 + _q4 + _q5) / 5.0;

  IF v_avg >= 4.5 THEN
    IF COALESCE(v_settings.free_drink_enabled, true) AND random() < 0.5 THEN
      v_label := '🥤 ফ্রি ড্রিঙ্ক'; v_discount := 0; v_free := 'free_drink';
    ELSE
      v_label := COALESCE(v_settings.reward_high_label, '২০% ছাড় (পরের অর্ডারে)');
      v_discount := COALESCE(v_settings.reward_high_discount, 20);
      v_free := NULL;
    END IF;
  ELSIF v_avg >= 3.5 THEN
    v_label := COALESCE(v_settings.reward_mid_label, '১৫% ছাড় (পরের অর্ডারে)');
    v_discount := COALESCE(v_settings.reward_mid_discount, 15);
    v_free := NULL;
  ELSE
    v_label := COALESCE(v_settings.reward_low_label, '১০% ছাড় (পরের অর্ডারে)');
    v_discount := COALESCE(v_settings.reward_low_discount, 10);
    v_free := NULL;
  END IF;

  v_code := 'SRV' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.surprise_coupons (restaurant_id, device_id, customer_phone, code,
    reward_label, discount_percent, free_item_text, source, survey_id)
  VALUES (_restaurant_id, _device_id, _customer_phone, v_code,
    v_label, v_discount, v_free, 'survey', v_survey_id)
  RETURNING id INTO v_coupon_id;

  RETURN jsonb_build_object(
    'success', true,
    'survey_id', v_survey_id,
    'coupon_id', v_coupon_id,
    'code', v_code,
    'reward_label', v_label,
    'discount_percent', v_discount,
    'expires_in_days', 30
  );
EXCEPTION WHEN unique_violation THEN
  RETURN jsonb_build_object('success', false, 'error', 'already_submitted');
END;
$$;

-- Public helper to fetch survey config (questions + enabled flag) for menu
CREATE OR REPLACE FUNCTION public.get_survey_config(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'enabled', COALESCE((SELECT enabled FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), true),
    'q1', COALESCE((SELECT q1_label FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), 'খাবারের স্বাদ কেমন ছিল?'),
    'q2', COALESCE((SELECT q2_label FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), 'সার্ভিস কেমন ছিল?'),
    'q3', COALESCE((SELECT q3_label FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), 'পরিবেশ (Ambience) কেমন?'),
    'q4', COALESCE((SELECT q4_label FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), 'মূল্যের তুলনায় মান (Value)?'),
    'q5', COALESCE((SELECT q5_label FROM public.restaurant_survey_settings WHERE restaurant_id = _restaurant_id), 'বন্ধুদের recommend করবেন?')
  );
$$;
