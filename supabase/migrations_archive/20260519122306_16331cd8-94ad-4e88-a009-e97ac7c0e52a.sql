
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS max_delivery_radius_km numeric NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS pricing_first_km numeric NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS pricing_first_km_flat_fee numeric NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS pricing_per_km_after numeric NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS peak_hour_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS peak_lunch_start time NOT NULL DEFAULT '12:00',
  ADD COLUMN IF NOT EXISTS peak_lunch_end time NOT NULL DEFAULT '14:30',
  ADD COLUMN IF NOT EXISTS peak_dinner_start time NOT NULL DEFAULT '19:00',
  ADD COLUMN IF NOT EXISTS peak_dinner_end time NOT NULL DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS peak_surge_multiplier numeric NOT NULL DEFAULT 1.3,
  ADD COLUMN IF NOT EXISTS service_multiplier_food numeric NOT NULL DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS service_multiplier_parcel numeric NOT NULL DEFAULT 1.0,
  ADD COLUMN IF NOT EXISTS service_multiplier_bazar numeric NOT NULL DEFAULT 1.1,
  ADD COLUMN IF NOT EXISTS service_multiplier_medicine numeric NOT NULL DEFAULT 1.2,
  ADD COLUMN IF NOT EXISTS service_multiplier_pickup_drop numeric NOT NULL DEFAULT 1.0;

CREATE TABLE IF NOT EXISTS public.entry_outside_shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  shop_name text NOT NULL,
  shop_phone text,
  pickup_address text NOT NULL,
  category text NOT NULL DEFAULT 'food',
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outside_shops_user ON public.entry_outside_shops(entry_user_id, is_active);

ALTER TABLE public.entry_outside_shops ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Entry user manages own shops" ON public.entry_outside_shops
  FOR ALL TO authenticated
  USING (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()))
  WITH CHECK (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()));

CREATE POLICY "Admins view all outside shops" ON public.entry_outside_shops
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER trg_outside_shops_updated_at
  BEFORE UPDATE ON public.entry_outside_shops
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
