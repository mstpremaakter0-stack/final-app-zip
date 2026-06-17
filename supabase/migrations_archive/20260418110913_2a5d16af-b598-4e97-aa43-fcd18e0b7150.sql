-- Tighten customer_profiles policies
DROP POLICY IF EXISTS "Anyone can insert customer profile" ON public.customer_profiles;
DROP POLICY IF EXISTS "Anyone can update own device profile" ON public.customer_profiles;

CREATE POLICY "Insert profile with valid device"
  ON public.customer_profiles FOR INSERT
  WITH CHECK (length(device_id) >= 8 AND restaurant_id IS NOT NULL);

CREATE POLICY "Update profile with valid device"
  ON public.customer_profiles FOR UPDATE
  USING (length(device_id) >= 8)
  WITH CHECK (length(device_id) >= 8);

-- Tighten review insert: rating bounds + order must exist + restaurant match
DROP POLICY IF EXISTS "Anyone insert review" ON public.customer_reviews;

CREATE POLICY "Insert valid review"
  ON public.customer_reviews FOR INSERT
  WITH CHECK (
    length(device_id) >= 8
    AND rating BETWEEN 1 AND 5
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.restaurant_id = customer_reviews.restaurant_id
    )
  );