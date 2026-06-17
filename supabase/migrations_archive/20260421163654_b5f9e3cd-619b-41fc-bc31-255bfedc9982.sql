-- Add source tracking to orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'qr',
  ADD COLUMN IF NOT EXISTS external_partner_name text,
  ADD COLUMN IF NOT EXISTS rider_name text,
  ADD COLUMN IF NOT EXISTS rider_phone text,
  ADD COLUMN IF NOT EXISTS delivery_status text;

-- Validation: source must be one of allowed values
CREATE OR REPLACE FUNCTION public.validate_order_source()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.source NOT IN ('qr','pos','external','phone') THEN
    RAISE EXCEPTION 'Invalid order source: %', NEW.source;
  END IF;
  IF NEW.delivery_status IS NOT NULL AND NEW.delivery_status NOT IN ('pending','assigned','out_for_delivery','delivered','cancelled') THEN
    RAISE EXCEPTION 'Invalid delivery_status: %', NEW.delivery_status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_order_source_trigger ON public.orders;
CREATE TRIGGER validate_order_source_trigger
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_order_source();

-- Index for source filtering on dashboard
CREATE INDEX IF NOT EXISTS idx_orders_source ON public.orders(source) WHERE source != 'qr';