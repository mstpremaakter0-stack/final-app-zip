
DROP POLICY IF EXISTS "Public read restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public read individual spin screenshot" ON storage.objects;

CREATE POLICY "Owner can list own restaurant assets"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'restaurant-assets'
  AND (
    public.owns_restaurant(((storage.foldername(name))[1])::uuid)
    OR public.is_super_admin()
  )
);

CREATE POLICY "Admin and owner can list spin screenshots"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'spin-screenshots'
  AND (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.spin_results sr
      WHERE sr.social_screenshot_url LIKE '%' || storage.objects.name
        AND public.owns_restaurant(sr.restaurant_id)
    )
  )
);
