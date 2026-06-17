-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Add review_rewards_enabled toggle column to restaurants
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS review_rewards_enabled boolean NOT NULL DEFAULT true;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Update validate_coupon_code to also accept surprise_coupons (survey/gift)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.validate_coupon_code(
  _code text,
  _restaurant_id uuid,
  _subtotal numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code        text;
  v_rr          public.review_rewards;
  v_sp          public.spin_results;
  v_sc          record;
  v_discount_pct numeric;
  v_discount_amt numeric;
BEGIN
  v_code := upper(trim(COALESCE(_code, '')));
  IF v_code = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'empty');
  END IF;

  -- ── 1. review_rewards (exact code match, restaurant-scoped) ─────────────
  SELECT * INTO v_rr FROM public.review_rewards
    WHERE upper(code) = v_code AND restaurant_id = _restaurant_id
    LIMIT 1;
  IF v_rr.id IS NOT NULL THEN
    IF v_rr.redeemed THEN
      RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
    END IF;
    IF v_rr.expires_at <= now() THEN
      RETURN jsonb_build_object('success', false, 'error', 'expired');
    END IF;
    v_discount_pct := v_rr.discount_percent;
    v_discount_amt := round((COALESCE(_subtotal, 0) * v_discount_pct / 100)::numeric, 2);
    RETURN jsonb_build_object(
      'success', true,
      'source', 'review',
      'code', v_rr.code,
      'discount_percent', v_discount_pct,
      'discount_amount', v_discount_amt,
      'reward_id', v_rr.id
    );
  END IF;

  -- ── 2. surprise_coupons (survey / gift rewards — device-bound) ──────────
  SELECT id, code, discount_percent, expires_at, is_redeemed,
         COALESCE(source, 'survey') AS source, reward_label
    INTO v_sc
    FROM public.surprise_coupons
   WHERE upper(code) = v_code AND restaurant_id = _restaurant_id
   LIMIT 1;
  IF v_sc.id IS NOT NULL THEN
    IF v_sc.is_redeemed THEN
      RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
    END IF;
    IF v_sc.expires_at <= now() THEN
      RETURN jsonb_build_object('success', false, 'error', 'expired');
    END IF;
    v_discount_pct := v_sc.discount_percent;
    v_discount_amt := round((COALESCE(_subtotal, 0) * v_discount_pct / 100)::numeric, 2);
    RETURN jsonb_build_object(
      'success', true,
      'source', v_sc.source,
      'code', v_sc.code,
      'discount_percent', v_discount_pct,
      'discount_amount', v_discount_amt,
      'reward_id', v_sc.id,
      'reward_label', v_sc.reward_label
    );
  END IF;

  -- ── 3. Spin code: format SPIN-XXXXXX ────────────────────────────────────
  IF v_code LIKE 'SPIN-%' THEN
    SELECT * INTO v_sp FROM public.spin_results
      WHERE restaurant_id = _restaurant_id
        AND upper(substr(id::text, 1, 6)) = substr(v_code, 6)
        AND prize_type = 'discount_pct'
      ORDER BY created_at DESC
      LIMIT 1;
    IF v_sp.id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'not_found');
    END IF;
    IF v_sp.redeemed_at IS NOT NULL OR v_sp.status = 'redeemed' THEN
      RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
    END IF;
    IF v_sp.status <> 'verified' THEN
      RETURN jsonb_build_object('success', false, 'error', 'not_verified');
    END IF;
    IF v_sp.created_at + interval '30 days' <= now() THEN
      RETURN jsonb_build_object('success', false, 'error', 'expired');
    END IF;
    v_discount_pct := v_sp.prize_value;
    v_discount_amt := round((COALESCE(_subtotal, 0) * v_discount_pct / 100)::numeric, 2);
    RETURN jsonb_build_object(
      'success', true,
      'source', 'spin',
      'code', v_code,
      'discount_percent', v_discount_pct,
      'discount_amount', v_discount_amt,
      'reward_id', v_sp.id,
      'prize_label', v_sp.prize_label
    );
  END IF;

  RETURN jsonb_build_object('success', false, 'error', 'not_found');
END;
$function$;

GRANT EXECUTE ON FUNCTION public.validate_coupon_code(text, uuid, numeric) TO anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Update get_active_review_rewards to respect review_rewards_enabled flag
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_active_review_rewards(
  _restaurant_id uuid,
  _device_id     text
)
RETURNS TABLE (
  id              uuid,
  code            text,
  discount_percent numeric,
  expires_at      timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rr.id, rr.code, rr.discount_percent, rr.expires_at
  FROM   public.review_rewards rr
  JOIN   public.restaurants    r  ON r.id = rr.restaurant_id
  WHERE  rr.restaurant_id = _restaurant_id
    AND  rr.device_id     = _device_id
    AND  length(_device_id) >= 8
    AND  rr.redeemed      = false
    AND  rr.expires_at    > now()
    AND  COALESCE(r.review_rewards_enabled, true) = true
  ORDER  BY rr.created_at DESC
  LIMIT  20;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_review_rewards(uuid, text) TO anon, authenticated;
