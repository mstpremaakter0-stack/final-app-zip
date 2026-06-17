-- 1. Add welcome_discount_used flag to customer_wallets
ALTER TABLE public.customer_wallets
  ADD COLUMN IF NOT EXISTS welcome_discount_used boolean NOT NULL DEFAULT false;

-- 2. Update loyalty_check_redeem to return welcome_discount_used
CREATE OR REPLACE FUNCTION public.loyalty_check_redeem(_phone text, _pin text, _order_total numeric)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
  v_min_redeem int;
  v_max_pct numeric;
  v_enabled boolean;
  v_earn_pct numeric;
  v_max_by_order int;
  v_max_redeemable int;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT loyalty_enabled, loyalty_min_redeem_points, loyalty_max_redeem_percent, loyalty_earn_percent
    INTO v_enabled, v_min_redeem, v_max_pct, v_earn_pct
  FROM public.platform_settings
  WHERE id = 1;

  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'loyalty_disabled', 'loyalty_enabled', false);
  END IF;

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone AND pin_hash = v_pin_hash;
  IF v_wallet IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials', 'loyalty_enabled', true);
  END IF;

  v_max_by_order := FLOOR(_order_total * v_max_pct / 100)::int;
  v_max_redeemable := LEAST(v_wallet.points_balance, v_max_by_order);

  RETURN jsonb_build_object(
    'success', true,
    'loyalty_enabled', true,
    'earn_percent', COALESCE(v_earn_pct, 2),
    'points_balance', v_wallet.points_balance,
    'balance', v_wallet.points_balance,
    'total_earned', v_wallet.total_earned,
    'total_redeemed', v_wallet.total_redeemed,
    'min_redeem', v_min_redeem,
    'max_redeemable', v_max_redeemable,
    'max_redeemable_points', v_max_redeemable,
    'max_discount_amount', v_max_redeemable,
    'can_redeem', v_wallet.points_balance >= v_min_redeem AND v_max_redeemable >= v_min_redeem,
    'welcome_discount_used', v_wallet.welcome_discount_used
  );
END;
$$;

-- 3. Function to mark welcome discount as used (called after first order)
CREATE OR REPLACE FUNCTION public.loyalty_mark_welcome_used(_phone text, _pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text;
  v_pin_hash text;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  UPDATE public.customer_wallets
    SET welcome_discount_used = true,
        updated_at = now()
  WHERE phone = v_phone
    AND pin_hash = v_pin_hash
    AND welcome_discount_used = false;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_mark_welcome_used(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_mark_welcome_used(text, text) TO anon, authenticated;
