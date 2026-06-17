-- Branding fields
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS tagline text,
  ADD COLUMN IF NOT EXISTS banner_url text;

-- Public bucket for logos + banners
INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-assets', 'restaurant-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Public read
CREATE POLICY "Public read restaurant assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'restaurant-assets');

-- Owner upload to their own folder (folder name = restaurant_id)
CREATE POLICY "Owner upload restaurant assets"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND public.owns_restaurant(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Owner update restaurant assets"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'restaurant-assets'
  AND public.owns_restaurant(((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Owner delete restaurant assets"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'restaurant-assets'
  AND public.owns_restaurant(((storage.foldername(name))[1])::uuid)
);