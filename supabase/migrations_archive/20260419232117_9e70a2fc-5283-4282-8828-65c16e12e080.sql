DROP VIEW IF EXISTS public.restaurants_public CASCADE;

CREATE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, slug, primary_color, logo_url, banner_url, tagline,
  custom_domain, fb_pixel_id, ga_measurement_id, gtm_container_id,
  is_approved, is_suspended,
  address, latitude, longitude, phone,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  weather_tagline_cold_bn, weather_tagline_cold_en,
  weather_tagline_hot_bn, weather_tagline_hot_en,
  weather_tagline_rainy_bn, weather_tagline_rainy_en,
  google_place_id, google_review_threshold, google_review_required_for_gift,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_advance_amount, reservation_min_lead_hours,
  bkash_number, nagad_number
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;