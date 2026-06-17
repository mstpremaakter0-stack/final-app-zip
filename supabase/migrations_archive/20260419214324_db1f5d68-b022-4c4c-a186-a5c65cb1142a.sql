
-- Helper function (create if missing)
CREATE OR REPLACE FUNCTION public.set_updated_at_now()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Notification provider settings
CREATE TABLE public.notification_provider_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key text NOT NULL UNIQUE,
  category text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  api_key text,
  api_secret text,
  sender_id text,
  from_number text,
  account_sid text,
  vapid_public_key text,
  vapid_private_key text,
  fcm_server_key text,
  fcm_project_id text,
  extra_config jsonb DEFAULT '{}'::jsonb,
  notes text,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_provider_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage notification providers"
  ON public.notification_provider_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER trg_notif_providers_updated
  BEFORE UPDATE ON public.notification_provider_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();

INSERT INTO public.notification_provider_settings (provider_key, category, enabled) VALUES
  ('twilio', 'sms', false),
  ('bulksms_bd', 'sms', false),
  ('web_push', 'push', false),
  ('fcm', 'push', false)
ON CONFLICT (provider_key) DO NOTHING;

-- 2. Email template settings
CREATE TABLE public.email_template_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL UNIQUE,
  display_name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  subject_override text,
  description text,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_template_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage email templates"
  ON public.email_template_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public can read enabled flags"
  ON public.email_template_settings FOR SELECT TO anon, authenticated
  USING (true);

CREATE TRIGGER trg_email_tpl_updated
  BEFORE UPDATE ON public.email_template_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();

INSERT INTO public.email_template_settings (template_key, display_name, enabled, description) VALUES
  ('owner-welcome', 'Owner Welcome', true, 'Sent when a new restaurant owner signs up'),
  ('order-receipt', 'Order Receipt', true, 'Sent to customer after placing an order'),
  ('daily-report', 'Daily Sales Report', true, 'Sent to owner each night with sales summary'),
  ('credit-low-alert', 'Credit Low Alert', true, 'Sent to owner when restaurant credit balance is low')
ON CONFLICT (template_key) DO NOTHING;

-- 3. Backup snapshots audit
CREATE TABLE public.backup_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  row_count integer NOT NULL DEFAULT 0,
  file_size_bytes bigint,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.backup_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view backup snapshots"
  ON public.backup_snapshots FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins insert backup snapshots"
  ON public.backup_snapshots FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX idx_backup_snapshots_created ON public.backup_snapshots (created_at DESC);
