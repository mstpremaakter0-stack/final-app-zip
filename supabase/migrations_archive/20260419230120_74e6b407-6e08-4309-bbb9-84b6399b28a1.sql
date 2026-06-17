CREATE OR REPLACE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id,
  name,
  slug,
  primary_color,
  logo_url,
  banner_url,
  tagline,
  custom_domain,
  fb_pixel_id,
  ga_measurement_id,
  gtm_container_id,
  is_approved,
  is_suspended,
  address,
  latitude,
  longitude,
  weather_suggestions_enabled,
  weather_cache,
  weather_cached_at,
  weather_tagline_cold_bn,
  weather_tagline_cold_en,
  weather_tagline_hot_bn,
  weather_tagline_hot_en,
  weather_tagline_rainy_bn,
  weather_tagline_rainy_en,
  google_place_id,
  google_review_threshold,
  google_review_required_for_gift
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;