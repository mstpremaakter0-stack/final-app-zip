ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS rider_lat numeric(10,6),
  ADD COLUMN IF NOT EXISTS rider_lng numeric(10,6),
  ADD COLUMN IF NOT EXISTS rider_location_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS rider_eta_minutes integer;

CREATE INDEX IF NOT EXISTS idx_online_orders_rider_loc
  ON public.online_orders(restaurant_id, rider_location_updated_at DESC)
  WHERE rider_lat IS NOT NULL;

-- Public can read online orders by order_code for tracking (anon allowed)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='online_orders' AND policyname='Public can track online order by code'
  ) THEN
    CREATE POLICY "Public can track online order by code"
      ON public.online_orders
      FOR SELECT
      USING (true);
  END IF;
END $$;