DROP VIEW IF EXISTS public.restaurants_public;

CREATE VIEW public.restaurants_public AS
SELECT
  id, slug, name, tagline, logo_url, banner_url, primary_color,
  address, latitude, longitude,
  happy_hour_enabled, happy_hour_start, happy_hour_end,
  happy_hour_discount_percent, happy_hour_override,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_min_lead_hours, reservation_advance_amount,
  spin_enabled, spin_win_rate,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  weather_tagline_cold_bn, weather_tagline_cold_en,
  weather_tagline_hot_bn,  weather_tagline_hot_en,
  weather_tagline_rainy_bn, weather_tagline_rainy_en,
  tier, custom_domain, bkash_number, nagad_number, created_at,
  google_place_id, google_review_threshold, google_review_required_for_gift,
  phone
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;