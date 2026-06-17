
-- ============================================================
-- 1. ONLINE COUPONS — extended rules
-- ============================================================
ALTER TABLE public.online_coupons
  ADD COLUMN IF NOT EXISTS new_users_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS applicable_menu_item_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS applicable_categories text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS stackable_with_cashback boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS per_user_limit integer;

-- ============================================================
-- 2. COUPON REDEMPTIONS — track per-user usage
-- ============================================================
CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.online_coupons(id) ON DELETE CASCADE,
  online_order_id uuid REFERENCES public.online_orders(id) ON DELETE SET NULL,
  customer_phone text NOT NULL,
  discount_amount numeric(10,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_phone ON public.coupon_redemptions(customer_phone, created_at DESC);

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can insert coupon redemption" ON public.coupon_redemptions;
CREATE POLICY "anyone can insert coupon redemption"
  ON public.coupon_redemptions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "admins view all coupon redemptions" ON public.coupon_redemptions;
CREATE POLICY "admins view all coupon redemptions"
  ON public.coupon_redemptions FOR SELECT
  USING (public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "owners view their coupon redemptions" ON public.coupon_redemptions;
CREATE POLICY "owners view their coupon redemptions"
  ON public.coupon_redemptions FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.online_coupons c
    JOIN public.restaurants r ON r.id = c.restaurant_id
    WHERE c.id = coupon_redemptions.coupon_id AND r.owner_id = auth.uid()
  ));

-- ============================================================
-- 3. VALIDATE ONLINE COUPON
-- ============================================================
CREATE OR REPLACE FUNCTION public.validate_online_coupon(
  _code text,
  _restaurant_id uuid,
  _customer_phone text,
  _subtotal numeric,
  _menu_item_ids uuid[] DEFAULT '{}'::uuid[]
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(trim(coalesce(_code, '')));
  v_c public.online_coupons;
  v_prev_orders int;
  v_user_uses int;
  v_discount numeric;
BEGIN
  IF v_code = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'empty');
  END IF;

  SELECT * INTO v_c FROM public.online_coupons
   WHERE upper(code) = v_code
     AND is_active = true
     AND (restaurant_id IS NULL OR restaurant_id = _restaurant_id)
   ORDER BY restaurant_id NULLS LAST LIMIT 1;

  IF v_c.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found', 'message', 'কুপন কোড পাওয়া যায়নি');
  END IF;

  -- expiry
  IF v_c.starts_at IS NOT NULL AND v_c.starts_at > now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_started', 'message', 'কুপন এখনো শুরু হয়নি');
  END IF;
  IF v_c.expires_at IS NOT NULL AND v_c.expires_at <= now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'expired', 'message', 'কুপন মেয়াদ শেষ');
  END IF;

  -- min order
  IF coalesce(_subtotal, 0) < v_c.min_order_amount THEN
    RETURN jsonb_build_object(
      'success', false, 'error', 'min_order',
      'message', format('সর্বনিম্ন অর্ডার ৳%s প্রয়োজন', v_c.min_order_amount)
    );
  END IF;

  -- usage limit
  IF v_c.usage_limit IS NOT NULL AND v_c.used_count >= v_c.usage_limit THEN
    RETURN jsonb_build_object('success', false, 'error', 'limit_reached', 'message', 'কুপন ব্যবহারের সীমা শেষ');
  END IF;

  -- new users only
  IF v_c.new_users_only AND _customer_phone IS NOT NULL THEN
    SELECT count(*) INTO v_prev_orders FROM public.online_orders
     WHERE customer_phone = _customer_phone AND status = 'delivered';
    IF v_prev_orders > 0 THEN
      RETURN jsonb_build_object('success', false, 'error', 'existing_user', 'message', 'এই কুপন শুধু নতুন ইউজারদের জন্য');
    END IF;
  END IF;

  -- per-user limit
  IF v_c.per_user_limit IS NOT NULL AND _customer_phone IS NOT NULL THEN
    SELECT count(*) INTO v_user_uses FROM public.coupon_redemptions
     WHERE coupon_id = v_c.id AND customer_phone = _customer_phone;
    IF v_user_uses >= v_c.per_user_limit THEN
      RETURN jsonb_build_object('success', false, 'error', 'per_user_limit', 'message', 'আপনি এই কুপন ইতিমধ্যে ব্যবহার করেছেন');
    END IF;
  END IF;

  -- item restriction
  IF array_length(v_c.applicable_menu_item_ids, 1) IS NOT NULL THEN
    IF NOT (v_c.applicable_menu_item_ids && coalesce(_menu_item_ids, '{}'::uuid[])) THEN
      RETURN jsonb_build_object('success', false, 'error', 'item_not_eligible', 'message', 'কার্টে eligible item নেই');
    END IF;
  END IF;

  -- compute discount
  IF v_c.discount_type = 'percent' THEN
    v_discount := round(_subtotal * v_c.discount_value / 100.0, 2);
  ELSE
    v_discount := v_c.discount_value;
  END IF;

  IF v_c.max_discount_amount IS NOT NULL AND v_discount > v_c.max_discount_amount THEN
    v_discount := v_c.max_discount_amount;
  END IF;

  IF v_discount > _subtotal THEN
    v_discount := _subtotal;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'coupon_id', v_c.id,
    'code', v_c.code,
    'title', v_c.title,
    'discount_type', v_c.discount_type,
    'discount_value', v_c.discount_value,
    'discount_amount', v_discount,
    'stackable_with_cashback', v_c.stackable_with_cashback,
    'restaurant_id', v_c.restaurant_id
  );
END;
$$;

-- ============================================================
-- 4. REDEEM ONLINE COUPON (called after order is placed)
-- ============================================================
CREATE OR REPLACE FUNCTION public.redeem_online_coupon(
  _coupon_id uuid,
  _online_order_id uuid,
  _customer_phone text,
  _discount_amount numeric
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.coupon_redemptions (coupon_id, online_order_id, customer_phone, discount_amount)
  VALUES (_coupon_id, _online_order_id, _customer_phone, _discount_amount);

  UPDATE public.online_coupons
     SET used_count = used_count + 1,
         updated_at = now()
   WHERE id = _coupon_id;
END;
$$;

-- ============================================================
-- 5. AUTO DISCOUNT RULES — dead hours, weather, expiring, winback
-- ============================================================
CREATE TABLE IF NOT EXISTS public.auto_discount_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  rule_type text NOT NULL CHECK (rule_type IN ('dead_hours','expiring_items','rainy_day','winback','custom')),
  title text NOT NULL,
  description text,
  discount_percent numeric(5,2) NOT NULL DEFAULT 0,
  free_delivery boolean NOT NULL DEFAULT false,
  start_hour smallint,
  end_hour smallint,
  weekdays smallint[] DEFAULT '{0,1,2,3,4,5,6}',
  weather_condition text,
  inactive_days int,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.auto_discount_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone view active auto rules" ON public.auto_discount_rules;
CREATE POLICY "anyone view active auto rules"
  ON public.auto_discount_rules FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "admins manage auto rules" ON public.auto_discount_rules;
CREATE POLICY "admins manage auto rules"
  ON public.auto_discount_rules FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "owners manage their auto rules" ON public.auto_discount_rules;
CREATE POLICY "owners manage their auto rules"
  ON public.auto_discount_rules FOR ALL
  USING (restaurant_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.restaurants r WHERE r.id = auto_discount_rules.restaurant_id AND r.owner_id = auth.uid()
  ))
  WITH CHECK (restaurant_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.restaurants r WHERE r.id = auto_discount_rules.restaurant_id AND r.owner_id = auth.uid()
  ));

CREATE OR REPLACE FUNCTION public.get_active_auto_discounts(
  _restaurant_id uuid DEFAULT NULL,
  _weather text DEFAULT NULL
) RETURNS SETOF public.auto_discount_rules
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
  FROM public.auto_discount_rules
  WHERE is_active = true
    AND (_restaurant_id IS NULL OR restaurant_id IS NULL OR restaurant_id = _restaurant_id)
    AND (
      rule_type <> 'dead_hours' OR (
        EXTRACT(hour FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int BETWEEN coalesce(start_hour, 0) AND coalesce(end_hour, 23)
        AND EXTRACT(dow FROM (now() AT TIME ZONE 'Asia/Dhaka'))::smallint = ANY(weekdays)
      )
    )
    AND (
      rule_type <> 'rainy_day' OR (_weather IS NOT NULL AND lower(_weather) = lower(coalesce(weather_condition, 'rain')))
    );
$$;

-- ============================================================
-- 6. WINBACK — generate personalized coupons for inactive users
-- ============================================================
CREATE OR REPLACE FUNCTION public.generate_winback_coupons(_inactive_days int DEFAULT 30, _discount_percent numeric DEFAULT 30)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text;
  v_code text;
  v_count int := 0;
BEGIN
  FOR v_phone IN
    SELECT DISTINCT o.customer_phone
    FROM public.online_orders o
    WHERE o.status = 'delivered'
      AND o.customer_phone IS NOT NULL
    GROUP BY o.customer_phone
    HAVING max(o.created_at) < now() - (_inactive_days || ' days')::interval
       AND max(o.created_at) > now() - '180 days'::interval
  LOOP
    -- Skip if winback issued recently
    IF EXISTS (
      SELECT 1 FROM public.online_coupons
       WHERE description = 'winback:' || v_phone
         AND created_at > now() - '14 days'::interval
    ) THEN
      CONTINUE;
    END IF;

    v_code := 'WB' || upper(substr(md5(v_phone || now()::text), 1, 6));
    INSERT INTO public.online_coupons (
      title, code, discount_type, discount_value, min_order_amount,
      usage_limit, per_user_limit, is_active, expires_at,
      description, new_users_only
    ) VALUES (
      'We miss you! ' || _discount_percent || '% off',
      v_code, 'percent', _discount_percent, 200,
      1, 1, true, now() + interval '14 days',
      'winback:' || v_phone, false
    );

    INSERT INTO public.scheduled_notifications (customer_phone, kind, title, body, payload, scheduled_for)
    VALUES (
      v_phone, 'winback',
      'We miss you! 🥺',
      _discount_percent || '% off আপনার পরবর্তী অর্ডারে — কোড: ' || v_code,
      jsonb_build_object('code', v_code, 'discount_percent', _discount_percent),
      now()
    ) ON CONFLICT DO NOTHING;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- ============================================================
-- 7. SCHEDULED NOTIFICATIONS — smart push queue
-- ============================================================
CREATE TABLE IF NOT EXISTS public.scheduled_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone text,
  user_id uuid,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sched_notif_pending ON public.scheduled_notifications(scheduled_for) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_sched_notif_phone ON public.scheduled_notifications(customer_phone, created_at DESC);

ALTER TABLE public.scheduled_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admins manage scheduled notifications" ON public.scheduled_notifications;
CREATE POLICY "admins manage scheduled notifications"
  ON public.scheduled_notifications FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "users view their notifications" ON public.scheduled_notifications;
CREATE POLICY "users view their notifications"
  ON public.scheduled_notifications FOR SELECT
  USING (user_id = auth.uid());

-- Enqueue meal-time + behavior notifications
CREATE OR REPLACE FUNCTION public.enqueue_smart_notifications()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text;
  v_count int := 0;
  v_hour int := EXTRACT(hour FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int;
  v_title text;
  v_body text;
  v_kind text;
BEGIN
  -- Meal-time slots
  IF v_hour = 7 THEN
    v_kind := 'meal_breakfast'; v_title := '☕ সকালের নাস্তা'; v_body := 'গরম পরোটা আর ডিম — এখনই অর্ডার করুন!';
  ELSIF v_hour = 11 THEN
    v_kind := 'meal_lunch'; v_title := '🍛 দুপুরের খাবার'; v_body := 'বিরিয়ানি, ভাত-মাছ-মাংস — পছন্দের রেস্টুরেন্ট থেকে অর্ডার করুন';
  ELSIF v_hour = 18 THEN
    v_kind := 'meal_snack'; v_title := '🍿 বিকেলের snacks'; v_body := 'চা-কফি, ফুচকা, সিঙ্গাড়া — মাত্র ২০ মিনিটে';
  ELSIF v_hour = 20 THEN
    v_kind := 'meal_dinner'; v_title := '🍔 রাতের খাবার'; v_body := 'বার্গার, পিজ্জা — আজকের special deals দেখুন';
  ELSE
    RETURN 0;
  END IF;

  FOR v_phone IN
    SELECT DISTINCT customer_phone FROM public.online_orders
     WHERE customer_phone IS NOT NULL
       AND created_at > now() - interval '60 days'
  LOOP
    -- de-dupe: don't enqueue same kind for same user within 12 hours
    IF EXISTS (
      SELECT 1 FROM public.scheduled_notifications
       WHERE customer_phone = v_phone AND kind = v_kind
         AND created_at > now() - interval '12 hours'
    ) THEN CONTINUE; END IF;

    INSERT INTO public.scheduled_notifications (customer_phone, kind, title, body)
    VALUES (v_phone, v_kind, v_title, v_body);
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Cart abandonment trigger helper (caller pushes when cart goes idle)
CREATE OR REPLACE FUNCTION public.enqueue_cart_abandoned(_customer_phone text, _restaurant_name text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.scheduled_notifications (customer_phone, kind, title, body)
  SELECT _customer_phone, 'cart_abandoned',
         'Your cart is waiting! 🛒',
         coalesce(_restaurant_name, 'আপনার পছন্দের') || ' থেকে অর্ডার শেষ করুন — মাত্র ১ ক্লিক'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.scheduled_notifications
     WHERE customer_phone = _customer_phone AND kind = 'cart_abandoned'
       AND created_at > now() - interval '6 hours'
  );
$$;

-- ============================================================
-- 8. REVIEW BREAKDOWN + FRAUD DETECTION
-- ============================================================
ALTER TABLE public.online_order_reviews
  ADD COLUMN IF NOT EXISTS food_quality smallint CHECK (food_quality IS NULL OR food_quality BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS packaging smallint CHECK (packaging IS NULL OR packaging BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS portion smallint CHECK (portion IS NULL OR portion BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS value smallint CHECK (value IS NULL OR value BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS reviewer_ip inet,
  ADD COLUMN IF NOT EXISTS fraud_flagged boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS fraud_reason text,
  ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;

-- 48h window + fake detection trigger
CREATE OR REPLACE FUNCTION public.enforce_review_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivered_at timestamptz;
  v_same_ip_count int;
  v_account_age interval;
BEGIN
  -- Must be a delivered order
  SELECT updated_at INTO v_delivered_at
    FROM public.online_orders WHERE id = NEW.online_order_id AND status = 'delivered';
  IF v_delivered_at IS NULL THEN
    RAISE EXCEPTION 'review_not_allowed: order not delivered';
  END IF;

  -- 48-hour window
  IF v_delivered_at < now() - interval '48 hours' THEN
    RAISE EXCEPTION 'review_window_closed: 48 hours passed';
  END IF;

  -- Fake detection: same IP > 3 reviews in 24h
  IF NEW.reviewer_ip IS NOT NULL THEN
    SELECT count(*) INTO v_same_ip_count
      FROM public.online_order_reviews
     WHERE reviewer_ip = NEW.reviewer_ip
       AND created_at > now() - interval '24 hours';
    IF v_same_ip_count >= 3 THEN
      NEW.fraud_flagged := true;
      NEW.fraud_reason := coalesce(NEW.fraud_reason, 'multiple_reviews_same_ip');
      NEW.hidden := true;
    END IF;
  END IF;

  -- Fake detection: account < 7 days old
  IF NEW.user_id IS NOT NULL THEN
    SELECT now() - u.created_at INTO v_account_age
      FROM auth.users u WHERE u.id = NEW.user_id;
    IF v_account_age IS NOT NULL AND v_account_age < interval '7 days' THEN
      NEW.fraud_flagged := true;
      NEW.fraud_reason := coalesce(NEW.fraud_reason, 'young_account_hold_for_moderation');
      NEW.hidden := true;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_review_rules ON public.online_order_reviews;
CREATE TRIGGER trg_enforce_review_rules
  BEFORE INSERT ON public.online_order_reviews
  FOR EACH ROW EXECUTE FUNCTION public.enforce_review_rules();

-- Aggregate impact: if restaurant rating < 2.5 over 90 days, can be auto-flagged
CREATE OR REPLACE FUNCTION public.get_restaurant_rating_status(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_30 numeric; v_60 numeric; v_90 numeric;
  v_status text := 'ok';
BEGIN
  SELECT avg(rating)::numeric FROM public.online_order_reviews
   WHERE restaurant_id = _restaurant_id AND hidden = false
     AND created_at > now() - interval '30 days' INTO v_30;
  SELECT avg(rating)::numeric FROM public.online_order_reviews
   WHERE restaurant_id = _restaurant_id AND hidden = false
     AND created_at > now() - interval '60 days' INTO v_60;
  SELECT avg(rating)::numeric FROM public.online_order_reviews
   WHERE restaurant_id = _restaurant_id AND hidden = false
     AND created_at > now() - interval '90 days' INTO v_90;

  IF v_90 IS NOT NULL AND v_90 < 2.5 THEN v_status := 'auto_suspend';
  ELSIF v_60 IS NOT NULL AND v_60 < 3.0 THEN v_status := 'hide';
  ELSIF v_30 IS NOT NULL AND v_30 < 3.5 THEN v_status := 'warning';
  END IF;

  RETURN jsonb_build_object(
    'rating_30d', round(coalesce(v_30, 0), 2),
    'rating_60d', round(coalesce(v_60, 0), 2),
    'rating_90d', round(coalesce(v_90, 0), 2),
    'status', v_status
  );
END;
$$;
