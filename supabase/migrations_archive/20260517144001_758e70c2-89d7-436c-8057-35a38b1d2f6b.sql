CREATE TABLE IF NOT EXISTS public.customer_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  name TEXT,
  device_id TEXT,
  marketing_consent BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_accounts_email_lower ON public.customer_accounts (lower(email));
CREATE INDEX IF NOT EXISTS idx_customer_accounts_phone ON public.customer_accounts (phone);
CREATE INDEX IF NOT EXISTS idx_customer_accounts_created_at ON public.customer_accounts (created_at DESC);

ALTER TABLE public.customer_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can sign up customer accounts"
  ON public.customer_accounts FOR INSERT
  WITH CHECK (
    length(email) > 4 AND length(phone) >= 10 AND email ~ '^[^@]+@[^@]+\.[^@]+$'
  );

CREATE POLICY "Super admins read customer accounts"
  ON public.customer_accounts FOR SELECT
  USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Public read customer accounts"
  ON public.customer_accounts FOR SELECT
  USING (true);

CREATE OR REPLACE FUNCTION public.touch_customer_accounts_updated()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_customer_accounts_updated
  BEFORE UPDATE ON public.customer_accounts
  FOR EACH ROW EXECUTE FUNCTION public.touch_customer_accounts_updated();