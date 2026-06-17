-- Add WhatsApp column
ALTER TABLE public.customer_wallets
  ADD COLUMN IF NOT EXISTS whatsapp text;

-- Recreate function with WhatsApp support and consistent response keys
CREATE OR REPLACE FUNCTION public.loyalty_register_or_login(
  _phone text,
  _pin text,
  _whatsapp text DEFAULT NULL
)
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

  v_pin_hash := encode(digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone;

  IF v_wallet IS NULL THEN
    INSERT INTO public.customer_wallets (phone, pin_hash, whatsapp)
    VALUES (v_phone, v_pin_hash, v_whatsapp)
    RETURNING * INTO v_wallet;
    RETURN jsonb_build_object(
      'success', true, 'created', true, 'is_new', true,
      'phone', v_wallet.phone, 'points_balance', v_wallet.points_balance,
      'whatsapp', v_wallet.whatsapp
    );
  END IF;

  IF v_wallet.pin_hash <> v_pin_hash THEN
    -- Distinguish "account exists but wrong PIN" so UI can show clear message
    RETURN jsonb_build_object('success', false, 'error', 'wallet_exists',
      'message', 'এই নম্বরে account আছে — সঠিক PIN দিন');
  END IF;

  -- If user provided WhatsApp on login and wallet has none, save it
  IF v_whatsapp IS NOT NULL AND v_wallet.whatsapp IS NULL THEN
    UPDATE public.customer_wallets SET whatsapp = v_whatsapp, updated_at = now()
    WHERE phone = v_phone
    RETURNING * INTO v_wallet;
  END IF;

  RETURN jsonb_build_object(
    'success', true, 'created', false, 'is_new', false,
    'phone', v_wallet.phone, 'points_balance', v_wallet.points_balance,
    'total_earned', v_wallet.total_earned, 'total_redeemed', v_wallet.total_redeemed,
    'whatsapp', v_wallet.whatsapp
  );
END;
$function$;