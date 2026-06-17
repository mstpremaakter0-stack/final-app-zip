
-- 1) New columns on platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS maintenance_mode boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS maintenance_message text DEFAULT 'আমরা শীঘ্রই ফিরছি — সিস্টেম আপডেট চলছে।',
  ADD COLUMN IF NOT EXISTS currency_symbol text NOT NULL DEFAULT '৳',
  ADD COLUMN IF NOT EXISTS currency_code text NOT NULL DEFAULT 'BDT',
  ADD COLUMN IF NOT EXISTS tax_percent numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS force_logout_at timestamptz;

-- 2) Helper: is current request in maintenance? (super_admins bypass)
CREATE OR REPLACE FUNCTION public.is_maintenance_mode()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT maintenance_mode FROM public.platform_settings WHERE id = 1),
    false
  ) AND NOT public.is_super_admin();
$$;

-- 3) Audit trigger for platform_settings changes
CREATE OR REPLACE FUNCTION public.log_platform_settings_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changes jsonb := '{}'::jsonb;
BEGIN
  IF NEW.maintenance_mode IS DISTINCT FROM OLD.maintenance_mode THEN
    changes := changes || jsonb_build_object('maintenance_mode', jsonb_build_object('old', OLD.maintenance_mode, 'new', NEW.maintenance_mode));
  END IF;
  IF NEW.maintenance_message IS DISTINCT FROM OLD.maintenance_message THEN
    changes := changes || jsonb_build_object('maintenance_message', jsonb_build_object('old', OLD.maintenance_message, 'new', NEW.maintenance_message));
  END IF;
  IF NEW.currency_symbol IS DISTINCT FROM OLD.currency_symbol THEN
    changes := changes || jsonb_build_object('currency_symbol', jsonb_build_object('old', OLD.currency_symbol, 'new', NEW.currency_symbol));
  END IF;
  IF NEW.currency_code IS DISTINCT FROM OLD.currency_code THEN
    changes := changes || jsonb_build_object('currency_code', jsonb_build_object('old', OLD.currency_code, 'new', NEW.currency_code));
  END IF;
  IF NEW.tax_percent IS DISTINCT FROM OLD.tax_percent THEN
    changes := changes || jsonb_build_object('tax_percent', jsonb_build_object('old', OLD.tax_percent, 'new', NEW.tax_percent));
  END IF;
  IF NEW.force_logout_at IS DISTINCT FROM OLD.force_logout_at THEN
    changes := changes || jsonb_build_object('force_logout_at', jsonb_build_object('old', OLD.force_logout_at, 'new', NEW.force_logout_at));
  END IF;

  IF changes <> '{}'::jsonb AND auth.uid() IS NOT NULL THEN
    INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), 'platform_settings_update', 'platform_settings', NULL, changes);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_platform_settings_change ON public.platform_settings;
CREATE TRIGGER trg_log_platform_settings_change
AFTER UPDATE ON public.platform_settings
FOR EACH ROW EXECUTE FUNCTION public.log_platform_settings_change();
