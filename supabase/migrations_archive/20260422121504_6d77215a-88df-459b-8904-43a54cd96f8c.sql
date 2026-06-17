-- Drop any conflicting prior policies created in earlier attempts (idempotent)
DROP POLICY IF EXISTS "Owners can list own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can upload to own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can update own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can delete own restaurant-assets" ON storage.objects;
DROP POLICY IF EXISTS "Owners can read own spin-screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload spin-screenshots" ON storage.objects;

-- restaurant-assets: storage API access restricted to owner/staff of the restaurant
-- (Direct CDN URLs still work for anon customers loading menu images / logos)
CREATE POLICY "Owners can list own restaurant-assets"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id::text = split_part(name, '/', 1)
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.staff_members sm
          WHERE sm.restaurant_id = r.id AND sm.user_id = auth.uid()
        )
      )
  )
);

CREATE POLICY "Owners can upload to own restaurant-assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id::text = split_part(name, '/', 1)
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.staff_members sm
          WHERE sm.restaurant_id = r.id AND sm.user_id = auth.uid()
        )
      )
  )
);

CREATE POLICY "Owners can update own restaurant-assets"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id::text = split_part(name, '/', 1)
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.staff_members sm
          WHERE sm.restaurant_id = r.id AND sm.user_id = auth.uid()
        )
      )
  )
);

CREATE POLICY "Owners can delete own restaurant-assets"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id::text = split_part(name, '/', 1)
      AND (
        r.owner_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.staff_members sm
          WHERE sm.restaurant_id = r.id AND sm.user_id = auth.uid()
        )
      )
  )
);

-- spin-screenshots: owner read via storage API (for signed URL flow)
CREATE POLICY "Owners can read own spin-screenshots"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'spin-screenshots'
  AND EXISTS (
    SELECT 1 FROM public.spin_results sr
    WHERE sr.social_screenshot_url LIKE '%' || name || '%'
      AND public.owns_restaurant(sr.restaurant_id)
  )
);

-- spin-screenshots: anonymous customers can upload during claim
CREATE POLICY "Anyone can upload spin-screenshots"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'spin-screenshots');