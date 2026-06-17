ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS fb_pixel_id text,
  ADD COLUMN IF NOT EXISTS ga_measurement_id text,
  ADD COLUMN IF NOT EXISTS gtm_container_id text;

-- Expose tracking IDs on public view so customer pages (anon) can read them
DROP VIEW IF EXISTS public.restaurants_public CASCADE;
CREATE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, slug, primary_color, logo_url, banner_url, tagline, custom_domain,
  fb_pixel_id, ga_measurement_id, gtm_container_id
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;