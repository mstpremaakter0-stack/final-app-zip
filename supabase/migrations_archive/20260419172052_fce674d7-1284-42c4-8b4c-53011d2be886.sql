CREATE OR REPLACE VIEW public.restaurants_public
WITH (security_invoker = on) AS
SELECT
  id, slug, name, tagline, logo_url, banner_url, primary_color, address,
  latitude, longitude,
  happy_hour_enabled, happy_hour_start, happy_hour_end, happy_hour_discount_percent, happy_hour_override,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_min_lead_hours, reservation_advance_amount,
  spin_enabled, spin_win_rate,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  tier, custom_domain, bkash_number, nagad_number, created_at,
  google_place_id, google_review_threshold,
  phone
FROM public.restaurants;