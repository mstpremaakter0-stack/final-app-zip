-- Drop if previously partial-created
DROP TABLE IF EXISTS public.riders CASCADE;
DROP TABLE IF EXISTS public.delivery_pricing_tiers CASCADE;

CREATE TABLE public.riders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text NOT NULL,
  nid_number text,
  vehicle_type text NOT NULL DEFAULT 'bike',
  is_online boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  verification_status text NOT NULL DEFAULT 'pending',
  current_lat numeric(10,6),
  current_lng numeric(10,6),
  location_updated_at timestamptz,
  last_delivered_at timestamptz,
  total_earnings numeric(12,2) NOT NULL DEFAULT 0,
  wallet_balance numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_riders_online_loc ON public.riders (is_online, location_updated_at DESC) WHERE is_online IS TRUE;
ALTER TABLE public.riders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rider sees own profile" ON public.riders FOR SELECT TO authenticated USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Rider updates own profile" ON public.riders FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Rider inserts own profile" ON public.riders FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin manages riders" ON public.riders FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "Public reads approved riders" ON public.riders FOR SELECT USING (is_active IS TRUE AND verification_status = 'approved');
CREATE TRIGGER trg_riders_updated BEFORE UPDATE ON public.riders FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE public.delivery_pricing_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_km numeric(6,2) NOT NULL,
  max_km numeric(6,2) NOT NULL,
  restaurant_charge numeric(10,2) NOT NULL,
  rider_payout numeric(10,2) NOT NULL,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.delivery_pricing_tiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads pricing tiers" ON public.delivery_pricing_tiers FOR SELECT USING (true);
CREATE POLICY "Super admin manages tiers" ON public.delivery_pricing_tiers FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());
CREATE TRIGGER trg_tiers_updated BEFORE UPDATE ON public.delivery_pricing_tiers FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

INSERT INTO public.delivery_pricing_tiers (min_km, max_km, restaurant_charge, rider_payout, sort_order) VALUES
  (0.1, 2, 35, 25, 1),
  (2, 4, 45, 35, 2),
  (4, 8, 60, 50, 3),
  (8, 15, 80, 65, 4);

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS rider_payout numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS assignment_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rider_phone text;

ALTER PUBLICATION supabase_realtime ADD TABLE public.riders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.delivery_pricing_tiers;

CREATE OR REPLACE FUNCTION public.find_nearest_available_rider(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, distance_km numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  r_lat numeric;
  r_lng numeric;
BEGIN
  SELECT latitude, longitude INTO r_lat, r_lng FROM public.restaurants WHERE id = p_restaurant_id;
  IF r_lat IS NULL OR r_lng IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT r.id,
    (6371 * acos(
      cos(radians(r_lat)) * cos(radians(r.current_lat)) *
      cos(radians(r.current_lng) - radians(r_lng)) +
      sin(radians(r_lat)) * sin(radians(r.current_lat))
    ))::numeric AS dist
  FROM public.riders r
  WHERE r.is_online IS TRUE
    AND r.is_active IS TRUE
    AND r.verification_status = 'approved'
    AND r.current_lat IS NOT NULL
    AND r.current_lng IS NOT NULL
    AND r.location_updated_at > now() - interval '5 minutes'
    AND (r.last_delivered_at IS NULL OR r.last_delivered_at < now() - interval '15 minutes')
  ORDER BY dist ASC
  LIMIT 1;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.pick_delivery_tier(p_distance_km numeric)
RETURNS TABLE(restaurant_charge numeric, rider_payout numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  SELECT t.restaurant_charge, t.rider_payout
  FROM public.delivery_pricing_tiers t
  WHERE t.active IS TRUE AND p_distance_km >= t.min_km AND p_distance_km <= t.max_km
  ORDER BY t.sort_order ASC
  LIMIT 1;
$fn$;