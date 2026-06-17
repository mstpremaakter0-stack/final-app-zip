ALTER TABLE public.notification_provider_settings
  ADD COLUMN IF NOT EXISTS last_tested_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_test_result jsonb;