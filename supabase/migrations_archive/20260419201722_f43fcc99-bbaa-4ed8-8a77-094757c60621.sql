ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS fb_pixel_id text,
  ADD COLUMN IF NOT EXISTS ga_measurement_id text,
  ADD COLUMN IF NOT EXISTS gtm_container_id text;