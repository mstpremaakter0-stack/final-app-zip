
-- Customer survey responses + auto-issued coupon system
-- 5 quick questions, on submit issue a single-use surprise coupon

CREATE TABLE IF NOT EXISTS public.customer_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  device_id text NOT NULL,
  customer_phone text,
  q1_food_rating int NOT NULL CHECK (q1_food_rating BETWEEN 1 AND 5),
  q2_service_rating int NOT NULL CHECK (q2_service_rating BETWEEN 1 AND 5),
  q3_ambience_rating int NOT NULL CHECK (q3_ambience_rating BETWEEN 1 AND 5),
  q4_value_rating int NOT NULL CHECK (q4_value_rating BETWEEN 1 AND 5),
  q5_recommend int NOT NULL CHECK (q5_recommend BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cust_surveys_rest ON public.customer_surveys(restaurant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cust_surveys_order ON public.customer_surveys(order_id) WHERE order_id IS NOT NULL;

ALTER TABLE public.customer_surveys ENABLE ROW LEVEL SECURITY;

-- Anyone (anon customer) can insert their own response
CREATE POLICY "anyone_insert_survey" ON public.customer_surveys FOR INSERT WITH CHECK (true);
-- Owner of the restaurant can read
CREATE POLICY "owner_read_surveys" ON public.customer_surveys FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid()));
-- Super admin
CREATE POLICY "admin_read_surveys" ON public.customer_surveys FOR SELECT
  USING (public.is_super_admin());

-- Surprise coupons issued to customers
CREATE TABLE IF NOT EXISTS public.surprise_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  customer_phone text,
  code text NOT NULL UNIQUE,
  reward_label text NOT NULL,
  discount_percent int NOT NULL DEFAULT 0,
  free_item_text text,
  source text NOT NULL DEFAULT 'survey',
  survey_id uuid REFERENCES public.customer_surveys(id) ON DELETE SET NULL,
  is_redeemed boolean NOT NULL DEFAULT false,
  redeemed_at timestamptz,
  redeemed_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coupons_rest ON public.surprise_coupons(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_device ON public.surprise_coupons(device_id);

ALTER TABLE public.surprise_coupons ENABLE ROW LEVEL SECURITY;

-- Public can read coupons by code (to validate)
CREATE POLICY "public_read_coupons" ON public.surprise_coupons FOR SELECT USING (true);
-- Owner of restaurant can read all & update redeem status
CREATE POLICY "owner_manage_coupons" ON public.surprise_coupons FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.owner_id = auth.uid()));

-- RPC: submit survey + issue coupon atomically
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
BEGIN
  -- Insert survey (will fail unique on order_id if duplicate)
  INSERT INTO public.customer_surveys (restaurant_id, order_id, device_id, customer_phone,
    q1_food_rating, q2_service_rating, q3_ambience_rating, q4_value_rating, q5_recommend, comment)
  VALUES (_restaurant_id, _order_id, _device_id, _customer_phone, _q1, _q2, _q3, _q4, _q5, _comment)
  RETURNING id INTO v_survey_id;

  v_avg := (_q1 + _q2 + _q3 + _q4 + _q5) / 5.0;

  -- Reward tier based on avg rating + a touch of randomness
  IF v_avg >= 4.5 THEN
    IF random() < 0.5 THEN
      v_label := '🥤 ফ্রি ড্রিঙ্ক'; v_discount := 0; v_free := 'free_drink';
    ELSE
      v_label := '২০% ছাড় (পরের অর্ডারে)'; v_discount := 20; v_free := NULL;
    END IF;
  ELSIF v_avg >= 3.5 THEN
    v_label := '১৫% ছাড় (পরের অর্ডারে)'; v_discount := 15; v_free := NULL;
  ELSE
    v_label := '১০% ছাড় (পরের অর্ডারে)'; v_discount := 10; v_free := NULL;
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
