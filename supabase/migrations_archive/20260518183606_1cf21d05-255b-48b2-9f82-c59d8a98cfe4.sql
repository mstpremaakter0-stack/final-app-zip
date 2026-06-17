-- Add delivery OTP for fraud-proof delivery confirmation
ALTER TABLE public.online_orders 
  ADD COLUMN IF NOT EXISTS delivery_otp TEXT;

-- Generate OTP automatically on insert (4-digit) for delivery orders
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_online_orders_set_otp ON public.online_orders;
CREATE TRIGGER trg_online_orders_set_otp
  BEFORE INSERT ON public.online_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_delivery_otp();

-- Backfill existing active orders that don't have OTP yet
UPDATE public.online_orders
SET delivery_otp = lpad((floor(random() * 10000))::text, 4, '0')
WHERE delivery_otp IS NULL
  AND fulfillment_type = 'delivery'
  AND status NOT IN ('delivered', 'cancelled');