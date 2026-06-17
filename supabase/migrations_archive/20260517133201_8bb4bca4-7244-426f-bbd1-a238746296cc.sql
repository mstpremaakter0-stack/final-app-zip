ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS pickup_code TEXT,
  ADD COLUMN IF NOT EXISTS pickup_verified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_online_orders_pickup_code
  ON public.online_orders (restaurant_id, pickup_code)
  WHERE pickup_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ensure_pickup_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.fulfillment_type IN ('pickup','preorder_pickup') AND (NEW.pickup_code IS NULL OR NEW.pickup_code = '') THEN
    NEW.pickup_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_pickup_code ON public.online_orders;
CREATE TRIGGER trg_ensure_pickup_code
BEFORE INSERT ON public.online_orders
FOR EACH ROW EXECUTE FUNCTION public.ensure_pickup_code();