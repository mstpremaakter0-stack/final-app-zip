
DROP VIEW IF EXISTS public.restaurants_public;
CREATE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, slug, primary_color, logo_url, banner_url, tagline,
  custom_domain, fb_pixel_id, ga_measurement_id, gtm_container_id,
  is_approved
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;
