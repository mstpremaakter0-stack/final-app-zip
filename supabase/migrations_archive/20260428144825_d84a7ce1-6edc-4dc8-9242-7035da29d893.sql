-- Remove all conflicting/duplicate storage policies for restaurant assets and spin screenshots
DROP POLICY IF EXISTS "Public read restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Owner can list own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Owner upload restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Owner update restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Owner delete restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can list own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can upload to own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can update own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can delete own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Super admin upload restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Super admin update restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Super admin delete restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Public read individual spin screenshot" ON storage.objects;
DROP POLICY IF EXISTS "Admin and owner can list spin screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Owner read spin screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Owners can read own spin-screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Anyone upload spin screenshot" ON storage.objects;
DROP POLICY IF EXISTS "Anyone upload spin screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Anyone upload spin screenshot (image only)" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload spin-screenshots" ON storage.objects;

-- Public read for restaurant-assets (logos and banners are intentionally public)
CREATE POLICY "Public read restaurant assets"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'restaurant-assets');

-- Owner / super admin upload to own folder (folder name = restaurant_id)
CREATE POLICY "Owner upload restaurant assets"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'restaurant-assets'
    AND (
      public.owns_restaurant(((storage.foldername(name))[1])::uuid)
      OR public.is_super_admin()
    )
  );

CREATE POLICY "Owner update restaurant assets"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND (
      public.owns_restaurant(((storage.foldername(name))[1])::uuid)
      OR public.is_super_admin()
    )
  );

CREATE POLICY "Owner delete restaurant assets"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND (
      public.owns_restaurant(((storage.foldername(name))[1])::uuid)
      OR public.is_super_admin()
    )
  );

-- Spin screenshots: anonymous customers can upload (image only)
CREATE POLICY "Anyone upload spin screenshot"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'spin-screenshots'
    AND (lower(storage.extension(name)) = ANY (ARRAY['jpg','jpeg','png','webp','gif','heic']))
  );

-- Spin screenshots: owner / super admin can read
CREATE POLICY "Owner read spin screenshots"
  ON storage.objects FOR SELECT TO authenticated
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

-- Ensure realtime publication includes feature toggle tables (idempotent)
DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.tier_feature_matrix; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurant_feature_overrides; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurants; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;