CREATE OR REPLACE FUNCTION public.is_admin_or_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'super_admin')
  )
$$;

DROP POLICY IF EXISTS "Admins manage notification providers" ON public.notification_provider_settings;
CREATE POLICY "Admins and super admins manage notification providers"
ON public.notification_provider_settings
FOR ALL
TO authenticated
USING (public.is_admin_or_super_admin(auth.uid()))
WITH CHECK (public.is_admin_or_super_admin(auth.uid()));

DROP POLICY IF EXISTS "Admins manage email templates" ON public.email_template_settings;
CREATE POLICY "Admins and super admins manage email templates"
ON public.email_template_settings
FOR ALL
TO authenticated
USING (public.is_admin_or_super_admin(auth.uid()))
WITH CHECK (public.is_admin_or_super_admin(auth.uid()));