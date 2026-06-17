-- Drop the old 3-arg overload (whatsapp) that's causing ambiguity
DROP FUNCTION IF EXISTS public.loyalty_register_or_login(text, text, text);

-- Add a forgot-PIN reset function: any phone owner can reset by re-entering phone + new PIN
CREATE OR REPLACE FUNCTION public.loyalty_reset_pin(_phone text, _new_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_phone text := regexp_replace(_phone, '\D', '', 'g');
  v_hash text;
BEGIN
  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  IF _new_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  v_hash := encode(extensions.digest(_new_pin || ':' || v_phone, 'sha256'), 'hex');

  UPDATE public.customer_wallets
     SET pin_hash = v_hash, updated_at = now()
   WHERE phone = v_phone;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_wallet', 'message', 'এই নম্বরে কোনো wallet নেই — Wallet খুলুন বাটনে চাপুন।');
  END IF;

  RETURN jsonb_build_object('success', true, 'message', 'PIN reset হয়েছে — এখন নতুন PIN দিয়ে login করুন।');
END;
$$;