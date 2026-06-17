-- Service type for universal order entry
DO $$ BEGIN
  CREATE TYPE public.online_service_type AS ENUM ('food','parcel','bazar','medicine');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS service_type public.online_service_type NOT NULL DEFAULT 'food',
  ADD COLUMN IF NOT EXISTS service_details jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Allow restaurant_id to be NULL for non-food services
ALTER TABLE public.online_orders ALTER COLUMN restaurant_id DROP NOT NULL;

-- Enforce: food orders MUST have restaurant_id; non-food MUST NOT (clean separation)
DO $$ BEGIN
  ALTER TABLE public.online_orders
    ADD CONSTRAINT online_orders_service_restaurant_ck
    CHECK (
      (service_type = 'food' AND restaurant_id IS NOT NULL)
      OR (service_type <> 'food')
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Update entry-user INSERT policy to allow non-food orders (no restaurant) too
DROP POLICY IF EXISTS "Entry user creates own orders" ON public.online_orders;
CREATE POLICY "Entry user creates own orders"
  ON public.online_orders FOR INSERT
  TO authenticated
  WITH CHECK (
    source = 'entry'::online_order_source
    AND entry_user_id IN (
      SELECT id FROM public.entry_users
      WHERE user_id = auth.uid()
        AND is_active IS TRUE
        AND verification_status = 'approved'::entry_verification_status
    )
  );

CREATE INDEX IF NOT EXISTS idx_online_orders_service_type
  ON public.online_orders (service_type, created_at DESC);