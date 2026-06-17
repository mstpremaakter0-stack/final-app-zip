
-- 1. Recreate restaurants_public WITHOUT sensitive payment columns + explicit security_invoker
DROP VIEW IF EXISTS public.restaurants_public CASCADE;
CREATE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, slug, primary_color, logo_url, banner_url, tagline,
  custom_domain, fb_pixel_id, ga_measurement_id, gtm_container_id,
  is_approved, is_suspended, address, latitude, longitude, phone,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  weather_tagline_cold_bn, weather_tagline_cold_en,
  weather_tagline_hot_bn, weather_tagline_hot_en,
  weather_tagline_rainy_bn, weather_tagline_rainy_en,
  google_place_id, google_review_threshold, google_review_required_for_gift,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_advance_amount, reservation_min_lead_hours,
  spin_enabled, spin_win_rate, spin_auto_verify
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;

-- 2. Force security_invoker on the other public views
ALTER VIEW public.platform_settings_public SET (security_invoker = true);
ALTER VIEW public.public_winners_feed SET (security_invoker = true);
ALTER VIEW public.admin_restaurant_stats SET (security_invoker = true);

-- 3. Tighten WITH CHECK policies
-- customer_surveys
DROP POLICY IF EXISTS anyone_insert_survey ON public.customer_surveys;
CREATE POLICY "Anyone insert survey for active restaurant"
ON public.customer_surveys FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = customer_surveys.restaurant_id
      AND r.is_approved = true
      AND r.is_suspended = false
  )
);

-- order_items
DROP POLICY IF EXISTS "Anyone insert order items" ON public.order_items;
CREATE POLICY "Anyone insert order items for valid order"
ON public.order_items FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    WHERE o.id = order_items.order_id
      AND r.is_approved = true
      AND r.is_suspended = false
  )
);

-- waiter_calls
DROP POLICY IF EXISTS "Anyone create waiter call" ON public.waiter_calls;
CREATE POLICY "Anyone create waiter call for active restaurant"
ON public.waiter_calls FOR INSERT
WITH CHECK (
  table_number >= 0
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = waiter_calls.restaurant_id
      AND r.is_approved = true
      AND r.is_suspended = false
  )
);
