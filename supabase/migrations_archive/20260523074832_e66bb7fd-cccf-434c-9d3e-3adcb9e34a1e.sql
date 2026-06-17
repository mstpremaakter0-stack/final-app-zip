ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS tracking_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS fb_capi_access_token text;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS fb_capi_access_token text;