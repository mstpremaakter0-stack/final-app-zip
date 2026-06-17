-- 1. Add expiry column
ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS delivery_otp_expires_at TIMESTAMPTZ;

-- 2. Update trigger to also set expiry (4 hours default)
CREATE OR REPLACE FUNCTION public.set_delivery_otp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.delivery_otp IS NULL AND NEW.fulfillment_type = 'delivery' THEN
    NEW.delivery_otp := lpad((floor(random() * 10000))::text, 4, '0');
  END IF;
  IF NEW.delivery_otp IS NOT NULL AND NEW.delivery_otp_expires_at IS NULL THEN
    NEW.delivery_otp_expires_at := now() + interval '4 hours';
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Backfill existing
UPDATE public.online_orders
SET delivery_otp_expires_at = created_at + interval '4 hours'
WHERE delivery_otp IS NOT NULL
  AND delivery_otp_expires_at IS NULL;

-- 4. Public RPC for customer-side resend (lookup by order_code)
CREATE OR REPLACE FUNCTION public.regenerate_delivery_otp(p_order_code TEXT)
RETURNS TABLE(delivery_otp TEXT, delivery_otp_expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_otp TEXT;
  new_exp TIMESTAMPTZ;
BEGIN
  new_otp := lpad((floor(random() * 10000))::text, 4, '0');
  new_exp := now() + interval '4 hours';

  UPDATE public.online_orders
  SET delivery_otp = new_otp,
      delivery_otp_expires_at = new_exp
  WHERE order_code = p_order_code
    AND fulfillment_type = 'delivery'
    AND status NOT IN ('delivered', 'cancelled');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'অর্ডার পাওয়া যায়নি বা এর জন্য OTP লাগে না';
  END IF;

  RETURN QUERY SELECT new_otp, new_exp;
END;
$$;

GRANT EXECUTE ON FUNCTION public.regenerate_delivery_otp(TEXT) TO anon, authenticated;