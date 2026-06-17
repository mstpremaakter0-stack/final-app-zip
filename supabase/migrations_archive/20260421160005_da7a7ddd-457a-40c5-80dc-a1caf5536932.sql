INSERT INTO public.notification_provider_settings (provider_key, category, enabled, notes)
VALUES ('gmail_smtp', 'email', false, 'Gmail SMTP — personal Gmail App Password based sender. Limit: 500 emails/day.')
ON CONFLICT (provider_key) DO NOTHING;