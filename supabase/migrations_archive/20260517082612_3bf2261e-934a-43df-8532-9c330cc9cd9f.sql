
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS is_online_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS online_price numeric(10,2),
  ADD COLUMN IF NOT EXISTS online_image text,
  ADD COLUMN IF NOT EXISTS online_description text;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS online_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS online_service_radius_km numeric(6,2) NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS online_delivery_fee_per_km numeric(10,2) NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS online_min_order_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS online_cover_image text,
  ADD COLUMN IF NOT EXISTS online_accept_bkash boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS online_accept_nagad boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS online_accept_cod boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS online_platform_fee_percent numeric(5,2) NOT NULL DEFAULT 5;

DO $$ BEGIN
  CREATE TYPE public.online_order_status AS ENUM
    ('pending','confirmed','preparing','ready','picked_up','delivered','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.online_payment_method AS ENUM ('bkash','nagad','cod');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.online_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_code text NOT NULL DEFAULT ('ON-' || upper(substring(gen_random_uuid()::text from 1 for 6))),
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_address text NOT NULL,
  customer_lat numeric(10,6),
  customer_lng numeric(10,6),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(10,2) NOT NULL DEFAULT 0,
  distance_km numeric(6,2),
  delivery_fee numeric(10,2) NOT NULL DEFAULT 0,
  platform_fee numeric(10,2) NOT NULL DEFAULT 0,
  total numeric(10,2) NOT NULL DEFAULT 0,
  payment_method public.online_payment_method NOT NULL DEFAULT 'cod',
  payment_trx_id text,
  payment_received boolean NOT NULL DEFAULT false,
  status public.online_order_status NOT NULL DEFAULT 'pending',
  notes text,
  rider_id uuid,
  rider_assigned_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_orders_restaurant ON public.online_orders(restaurant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_orders_code ON public.online_orders(order_code);

ALTER TABLE public.online_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can create online orders" ON public.online_orders;
CREATE POLICY "Public can create online orders"
  ON public.online_orders FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public can view online orders" ON public.online_orders;
CREATE POLICY "Public can view online orders"
  ON public.online_orders FOR SELECT USING (true);

DROP POLICY IF EXISTS "Owner update online orders" ON public.online_orders;
CREATE POLICY "Owner update online orders"
  ON public.online_orders FOR UPDATE
  USING (public.owns_restaurant(restaurant_id))
  WITH CHECK (public.owns_restaurant(restaurant_id));

DROP POLICY IF EXISTS "Super admin manage online orders" ON public.online_orders;
CREATE POLICY "Super admin manage online orders"
  ON public.online_orders FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

DROP TRIGGER IF EXISTS trg_online_orders_updated_at ON public.online_orders;
CREATE TRIGGER trg_online_orders_updated_at
  BEFORE UPDATE ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.online_orders;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
