-- 1. Helper: is current user a super admin?
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'super_admin'
  )
$$;

-- 2. Audit log table
CREATE TABLE public.admin_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL,
  action text NOT NULL,
  target_type text,
  target_id uuid,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin view actions" ON public.admin_actions
  FOR SELECT USING (public.is_super_admin());
CREATE POLICY "Super admin insert actions" ON public.admin_actions
  FOR INSERT WITH CHECK (public.is_super_admin() AND admin_user_id = auth.uid());

-- 3. Allow super admins to manage user_roles
CREATE POLICY "Super admin view all roles" ON public.user_roles
  FOR SELECT USING (public.is_super_admin());
CREATE POLICY "Super admin insert roles" ON public.user_roles
  FOR INSERT WITH CHECK (public.is_super_admin());
CREATE POLICY "Super admin update roles" ON public.user_roles
  FOR UPDATE USING (public.is_super_admin());
CREATE POLICY "Super admin delete roles" ON public.user_roles
  FOR DELETE USING (public.is_super_admin());

-- 4. Allow super admins to delete any restaurant
CREATE POLICY "Super admin delete restaurants" ON public.restaurants
  FOR DELETE USING (public.is_super_admin());
CREATE POLICY "Super admin update restaurants" ON public.restaurants
  FOR UPDATE USING (public.is_super_admin());

-- 5. Super admins can view all profiles, orders, menu_items for platform stats
CREATE POLICY "Super admin view all profiles" ON public.profiles
  FOR SELECT USING (public.is_super_admin());
CREATE POLICY "Super admin view all orders" ON public.orders
  FOR SELECT USING (public.is_super_admin());

-- 6. Bootstrap function: assigns the FIRST super admin (one-time only)
CREATE OR REPLACE FUNCTION public.bootstrap_super_admin()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_existing_count int;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT COUNT(*) INTO v_existing_count FROM public.user_roles WHERE role = 'super_admin';
  IF v_existing_count > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'A super admin already exists');
  END IF;

  INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, 'super_admin');
  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id)
    VALUES (v_uid, 'bootstrap_super_admin', 'user', v_uid);

  RETURN jsonb_build_object('success', true);
END;
$$;