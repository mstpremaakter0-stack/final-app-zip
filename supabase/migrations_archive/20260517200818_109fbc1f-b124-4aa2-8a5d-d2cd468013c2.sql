ALTER TABLE public.customer_app_settings
  ADD COLUMN IF NOT EXISTS privacy_icon text NOT NULL DEFAULT '🛡️',
  ADD COLUMN IF NOT EXISTS data_collection_icon text NOT NULL DEFAULT '📋',
  ADD COLUMN IF NOT EXISTS third_party_icon text NOT NULL DEFAULT '🔗';