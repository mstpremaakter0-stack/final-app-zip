-- 1. Add spin_auto_verify toggle to restaurants (default ON for simplified flow)
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS spin_auto_verify boolean NOT NULL DEFAULT true;

-- 2. Fix submit_spin_claim: use correct prize_type strings ('discount_pct','discount_flat')
--    and honor the per-restaurant spin_auto_verify toggle.
CREATE OR REPLACE FUNCTION public.submit_spin_claim(
  _result_id uuid, _phone text, _screenshot_url text, _post_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.spin_results;
  v_phone text;
  v_auto_verify boolean := false;
  v_new_status text;
  v_restaurant_auto boolean := true;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  SELECT * INTO v_row FROM public.spin_results WHERE id = _result_id;
  IF v_row IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_found'); END IF;

  IF v_row.customer_phone NOT LIKE 'anon%' AND v_row.customer_phone <> v_phone THEN
    RETURN jsonb_build_object('success', false, 'error', 'phone_mismatch');
  END IF;
  IF v_row.status NOT IN ('won','pending_verify') THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_claimable');
  END IF;

  SELECT COALESCE(spin_auto_verify, true) INTO v_restaurant_auto
    FROM public.restaurants WHERE id = v_row.restaurant_id;

  -- Auto-verify if (restaurant has toggle ON) OR (small prize fallback)
  IF v_restaurant_auto
     OR v_row.prize_type = 'free_item'
     OR (v_row.prize_type = 'discount_pct'  AND v_row.prize_value <= 10)
     OR (v_row.prize_type = 'discount_flat' AND v_row.prize_value <= 50)
  THEN
    v_auto_verify := true;
    v_new_status := 'verified';
  ELSE
    v_new_status := 'pending_verify';
  END IF;

  UPDATE public.spin_results
    SET social_screenshot_url = COALESCE(_screenshot_url, social_screenshot_url),
        social_post_url = COALESCE(_post_url, social_post_url),
        status = v_new_status,
        verified_at = CASE WHEN v_auto_verify THEN now() ELSE verified_at END,
        admin_note = CASE WHEN v_auto_verify THEN 'auto-verified' ELSE admin_note END
    WHERE id = _result_id;

  RETURN jsonb_build_object('success', true, 'auto_verified', v_auto_verify);
END;
$function$;

-- 3. New: instant auto-claim for spin results when restaurant has spin_auto_verify ON.
--    Used by CustomerSpin to skip the screenshot/post upload entirely.
CREATE OR REPLACE FUNCTION public.auto_claim_spin(_result_id uuid, _phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.spin_results;
  v_phone text;
  v_restaurant_auto boolean := false;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  SELECT * INTO v_row FROM public.spin_results WHERE id = _result_id;
  IF v_row IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_found'); END IF;

  SELECT COALESCE(spin_auto_verify, true) INTO v_restaurant_auto
    FROM public.restaurants WHERE id = v_row.restaurant_id;
  IF NOT v_restaurant_auto THEN
    RETURN jsonb_build_object('success', false, 'error', 'auto_verify_disabled');
  END IF;

  IF v_row.customer_phone NOT LIKE 'anon%' AND v_row.customer_phone <> v_phone THEN
    RETURN jsonb_build_object('success', false, 'error', 'phone_mismatch');
  END IF;
  IF v_row.status NOT IN ('won','pending_verify') THEN
    RETURN jsonb_build_object('success', true, 'already', true, 'status', v_row.status);
  END IF;

  UPDATE public.spin_results
    SET status = 'verified',
        verified_at = COALESCE(verified_at, now()),
        admin_note = COALESCE(admin_note, 'auto-verified (instant)')
    WHERE id = _result_id;

  RETURN jsonb_build_object('success', true, 'auto_verified', true);
END;
$function$;

-- 4. Public coupon validator. Customer types a code; we return discount info if valid.
--    Looks up review_rewards (by code) and spin_results (by SPIN-XXXXXX prefix of UUID).
CREATE OR REPLACE FUNCTION public.validate_coupon_code(
  _code text, _restaurant_id uuid, _subtotal numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code text;
  v_rr public.review_rewards;
  v_sp public.spin_results;
  v_discount_pct numeric;
  v_discount_amt numeric;
BEGIN
  v_code := upper(trim(COALESCE(_code,'')));
  IF v_code = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'empty');
  END IF;

  -- Try review_rewards first (exact code match, restaurant-scoped)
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
    v_discount_amt := round( (COALESCE(_subtotal,0) * v_discount_pct / 100)::numeric, 2);
    RETURN jsonb_build_object(
      'success', true,
      'source', 'review',
      'code', v_rr.code,
      'discount_percent', v_discount_pct,
      'discount_amount', v_discount_amt,
      'reward_id', v_rr.id
    );
  END IF;

  -- Spin code: format SPIN-XXXXXX (first 6 of UUID, uppercased)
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
    v_discount_amt := round( (COALESCE(_subtotal,0) * v_discount_pct / 100)::numeric, 2);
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
GRANT EXECUTE ON FUNCTION public.auto_claim_spin(uuid, text) TO anon, authenticated;