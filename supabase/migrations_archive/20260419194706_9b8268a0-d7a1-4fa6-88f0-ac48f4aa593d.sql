-- Add per-restaurant platform fee override
-- NULL = use platform default (platform_settings.fee_percent)
-- Numeric value (0-100) = use this exact percent for new orders
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS platform_fee_percent numeric NULL;

-- Validation: allow NULL or 0-100 only
ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_platform_fee_percent_check;
ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_platform_fee_percent_check
  CHECK (platform_fee_percent IS NULL OR (platform_fee_percent >= 0 AND platform_fee_percent <= 100));

COMMENT ON COLUMN public.restaurants.platform_fee_percent IS
  'Per-restaurant platform fee override (0-100). NULL = use platform_settings.fee_percent default. Applied only to new orders.';