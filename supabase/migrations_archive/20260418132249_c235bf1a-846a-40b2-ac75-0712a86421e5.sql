CREATE POLICY "Super admin upload restaurant assets"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'restaurant-assets' AND public.is_super_admin());

CREATE POLICY "Super admin update restaurant assets"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'restaurant-assets' AND public.is_super_admin());

CREATE POLICY "Super admin delete restaurant assets"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'restaurant-assets' AND public.is_super_admin());