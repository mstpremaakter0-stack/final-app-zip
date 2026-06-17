ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS app_link text,
  ADD COLUMN IF NOT EXISTS app_name text DEFAULT 'Flavor!',
  ADD COLUMN IF NOT EXISTS app_tagline text DEFAULT 'Smart QR Ordering · Bangladesh''s favourite';
