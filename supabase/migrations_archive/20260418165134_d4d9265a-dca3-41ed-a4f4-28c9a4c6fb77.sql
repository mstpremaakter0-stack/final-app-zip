CREATE OR REPLACE FUNCTION public.loyalty_register_or_login(_phone text, _pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  IF _pin IS NULL OR length(_pin) <> 4 OR _pin !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone;

  IF v_wallet IS NULL THEN
    INSERT INTO public.customer_wallets (phone, pin_hash)
    VALUES (v_phone, v_pin_hash)
    RETURNING * INTO v_wallet;
    RETURN jsonb_build_object(
      'success', true,
      'created', true,
      'is_new', true,
      'phone', v_wallet.phone,
      'points_balance', v_wallet.points_balance,
      'balance', v_wallet.points_balance,
      'whatsapp', v_wallet.whatsapp
    );
  END IF;

  IF v_wallet.pin_hash <> v_pin_hash THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'wallet_exists',
      'message', 'এই নম্বরে account আছে — সঠিক PIN দিন'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'created', false,
    'is_new', false,
    'phone', v_wallet.phone,
    'points_balance', v_wallet.points_balance,
    'balance', v_wallet.points_balance,
    'total_earned', v_wallet.total_earned,
    'total_redeemed', v_wallet.total_redeemed,
    'whatsapp', v_wallet.whatsapp
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.loyalty_register_or_login(_phone text, _pin text, _whatsapp text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text;
  v_whatsapp text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_whatsapp := NULLIF(regexp_replace(COALESCE(_whatsapp,''), '[^0-9]', '', 'g'), '');

  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  IF _pin IS NULL OR length(_pin) <> 4 OR _pin !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone;

  IF v_wallet IS NULL THEN
    INSERT INTO public.customer_wallets (phone, pin_hash, whatsapp)
    VALUES (v_phone, v_pin_hash, v_whatsapp)
    RETURNING * INTO v_wallet;
    RETURN jsonb_build_object(
      'success', true,
      'created', true,
      'is_new', true,
      'phone', v_wallet.phone,
      'points_balance', v_wallet.points_balance,
      'balance', v_wallet.points_balance,
      'whatsapp', v_wallet.whatsapp
    );
  END IF;

  IF v_wallet.pin_hash <> v_pin_hash THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'wallet_exists',
      'message', 'এই নম্বরে account আছে — সঠিক PIN দিন'
    );
  END IF;

  IF v_whatsapp IS NOT NULL AND v_wallet.whatsapp IS NULL THEN
    UPDATE public.customer_wallets
    SET whatsapp = v_whatsapp,
        updated_at = now()
    WHERE phone = v_phone
    RETURNING * INTO v_wallet;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'created', false,
    'is_new', false,
    'phone', v_wallet.phone,
    'points_balance', v_wallet.points_balance,
    'balance', v_wallet.points_balance,
    'total_earned', v_wallet.total_earned,
    'total_redeemed', v_wallet.total_redeemed,
    'whatsapp', v_wallet.whatsapp
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.loyalty_check_redeem(_phone text, _pin text, _order_total numeric)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    'min_redeem', v_min_redeem,
    'max_redeemable', v_max_redeemable,
    'max_redeemable_points', v_max_redeemable,
    'max_discount_amount', v_max_redeemable,
    'can_redeem', v_wallet.points_balance >= v_min_redeem AND v_max_redeemable >= v_min_redeem
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.loyalty_apply_redeem(_order_id uuid, _phone text, _pin text, _points integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
  v_order public.orders;
  v_min int;
  v_max_pct numeric;
  v_enabled boolean;
  v_new_balance int;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT loyalty_enabled, loyalty_min_redeem_points, loyalty_max_redeem_percent
    INTO v_enabled, v_min, v_max_pct FROM public.platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'loyalty_disabled');
  END IF;

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone AND pin_hash = v_pin_hash;
  IF v_wallet IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF v_order.loyalty_points_redeemed > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
  END IF;

  IF _points < v_min OR _points > v_wallet.points_balance THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_points');
  END IF;
  IF _points > FLOOR((v_order.total + _points) * v_max_pct / 100)::int THEN
    RETURN jsonb_build_object('success', false, 'error', 'exceeds_max_percent');
  END IF;

  v_new_balance := v_wallet.points_balance - _points;
  UPDATE public.customer_wallets
    SET points_balance = v_new_balance,
        total_redeemed = total_redeemed + _points,
        updated_at = now()
    WHERE phone = v_phone;

  UPDATE public.orders
    SET loyalty_phone = v_phone,
        loyalty_points_redeemed = _points,
        loyalty_discount_amount = _points
    WHERE id = _order_id;

  INSERT INTO public.loyalty_transactions (phone, restaurant_id, order_id, type, points, balance_after, note)
  VALUES (v_phone, v_order.restaurant_id, _order_id, 'redeem', -_points, v_new_balance, 'Redeemed at checkout');

  RETURN jsonb_build_object('success', true, 'points_balance', v_new_balance, 'balance', v_new_balance);
END;
$function$;