-- 1. Weather tagline columns on restaurants (separate Bn/En for each condition)
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS weather_tagline_cold_bn text DEFAULT 'ঠান্ডা আবহাওয়া — গরম স্যুপ বা চা ট্রাই করুন!',
  ADD COLUMN IF NOT EXISTS weather_tagline_cold_en text DEFAULT 'Chilly weather — try hot soup or tea!',
  ADD COLUMN IF NOT EXISTS weather_tagline_hot_bn  text DEFAULT 'গরম দিনে ঠান্ডা পানীয় ও আইসক্রিম!',
  ADD COLUMN IF NOT EXISTS weather_tagline_hot_en  text DEFAULT 'Hot day — try cold drinks and ice cream!',
  ADD COLUMN IF NOT EXISTS weather_tagline_rainy_bn text DEFAULT 'বৃষ্টির দিনে গরম খিচুড়ি বা চা!',
  ADD COLUMN IF NOT EXISTS weather_tagline_rainy_en text DEFAULT 'Rainy day — try khichuri or hot tea!',
  ADD COLUMN IF NOT EXISTS google_review_required_for_gift boolean NOT NULL DEFAULT false;

-- 2. RPC: verify a surprise coupon code (owner side)
CREATE OR REPLACE FUNCTION public.verify_surprise_coupon(_restaurant_id uuid, _code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon record;
BEGIN
  -- Only the owner of the restaurant can verify
  IF NOT public.owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO v_coupon
  FROM public.surprise_coupons
  WHERE restaurant_id = _restaurant_id
    AND upper(code) = upper(trim(_code))
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found');
  END IF;

  IF v_coupon.is_redeemed THEN
    RETURN jsonb_build_object(
      'success', false, 'error', 'already_redeemed',
      'redeemed_at', v_coupon.redeemed_at,
      'reward_label', v_coupon.reward_label
    );
  END IF;

  IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'expired',
      'expires_at', v_coupon.expires_at, 'reward_label', v_coupon.reward_label);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'reward_label', v_coupon.reward_label,
    'discount_percent', v_coupon.discount_percent,
    'free_item_text', v_coupon.free_item_text,
    'expires_at', v_coupon.expires_at,
    'customer_phone', v_coupon.customer_phone
  );
END;
$$;

-- 3. RPC: redeem a surprise coupon (mark as used)
CREATE OR REPLACE FUNCTION public.redeem_surprise_coupon(_restaurant_id uuid, _code text, _order_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon record;
BEGIN
  IF NOT public.owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO v_coupon
  FROM public.surprise_coupons
  WHERE restaurant_id = _restaurant_id
    AND upper(code) = upper(trim(_code))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found');
  END IF;

  IF v_coupon.is_redeemed THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
  END IF;

  IF v_coupon.expires_at IS NOT NULL AND v_coupon.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'expired');
  END IF;

  UPDATE public.surprise_coupons
  SET is_redeemed = true,
      redeemed_at = now(),
      redeemed_order_id = _order_id
  WHERE id = v_coupon.id;

  RETURN jsonb_build_object(
    'success', true,
    'coupon_id', v_coupon.id,
    'reward_label', v_coupon.reward_label,
    'discount_percent', v_coupon.discount_percent
  );
END;
$$;