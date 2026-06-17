-- 1. Weather + location columns on restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS latitude numeric,
  ADD COLUMN IF NOT EXISTS longitude numeric,
  ADD COLUMN IF NOT EXISTS weather_suggestions_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS weather_cache jsonb,
  ADD COLUMN IF NOT EXISTS weather_cached_at timestamptz;

-- 2. Meal period enum + column on menu_items
DO $$ BEGIN
  CREATE TYPE public.meal_period AS ENUM ('all_day','breakfast','lunch','snack','dinner','late_night');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS meal_periods public.meal_period[] NOT NULL DEFAULT ARRAY['all_day']::public.meal_period[],
  ADD COLUMN IF NOT EXISTS weather_tags text[] NOT NULL DEFAULT ARRAY[]::text[];

-- weather_tags free-text values like: 'rainy', 'hot', 'cold' (owner sets per item)

-- 3. Hot-zone: customer location pings (anonymous, with consent)
CREATE TABLE IF NOT EXISTS public.customer_location_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  latitude numeric NOT NULL,
  longitude numeric NOT NULL,
  accuracy_m numeric,
  source text NOT NULL DEFAULT 'menu',
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loc_pings_restaurant_created ON public.customer_location_pings(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loc_pings_latlng ON public.customer_location_pings(latitude, longitude);

ALTER TABLE public.customer_location_pings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone insert location ping"
ON public.customer_location_pings FOR INSERT
WITH CHECK (
  length(device_id) >= 8
  AND latitude BETWEEN -90 AND 90
  AND longitude BETWEEN -180 AND 180
  AND restaurant_id IS NOT NULL
);

CREATE POLICY "Owner view restaurant pings"
ON public.customer_location_pings FOR SELECT
USING (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view all pings"
ON public.customer_location_pings FOR SELECT
USING (is_super_admin());