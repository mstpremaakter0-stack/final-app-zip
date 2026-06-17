CREATE TABLE IF NOT EXISTS public.admin_db_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL DEFAULT 'External Database',
  connection_string text NOT NULL,
  host_preview text,
  is_active boolean NOT NULL DEFAULT true,
  last_verified_at timestamptz,
  last_verify_status text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_db_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin select db connections"
ON public.admin_db_connections FOR SELECT USING (is_super_admin());

CREATE POLICY "Super admin insert db connections"
ON public.admin_db_connections FOR INSERT WITH CHECK (is_super_admin());

CREATE POLICY "Super admin update db connections"
ON public.admin_db_connections FOR UPDATE USING (is_super_admin()) WITH CHECK (is_super_admin());

CREATE POLICY "Super admin delete db connections"
ON public.admin_db_connections FOR DELETE USING (is_super_admin());

CREATE OR REPLACE FUNCTION public.tg_admin_db_connections_touch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_admin_db_connections_updated_at
BEFORE UPDATE ON public.admin_db_connections
FOR EACH ROW EXECUTE FUNCTION public.tg_admin_db_connections_touch();