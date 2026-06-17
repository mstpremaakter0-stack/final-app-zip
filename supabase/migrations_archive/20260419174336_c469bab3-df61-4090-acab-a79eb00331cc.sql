-- Fix function search_path
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Tighten public-read policy on loyalty settings (no longer always-true)
DROP POLICY IF EXISTS "Public view loyalty settings" ON public.restaurant_loyalty_settings;

CREATE POLICY "Public view active loyalty settings"
  ON public.restaurant_loyalty_settings FOR SELECT
  USING (welcome_enabled = true OR vip_enabled = true);