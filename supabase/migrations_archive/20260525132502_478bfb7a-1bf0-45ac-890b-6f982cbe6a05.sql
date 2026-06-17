-- =====================================================================
-- 1) platform_settings_kv: restrict SELECT to super_admin only
-- =====================================================================
DROP POLICY IF EXISTS "Business roles read kv" ON public.platform_settings_kv;
DROP POLICY IF EXISTS "Authenticated read kv" ON public.platform_settings_kv;
DROP POLICY IF EXISTS "Public read kv" ON public.platform_settings_kv;

CREATE POLICY "Super admin read kv"
  ON public.platform_settings_kv
  FOR SELECT
  TO authenticated
  USING (is_super_admin());

-- Safe RPC exposing only whitelisted non-secret keys to business roles
CREATE OR REPLACE FUNCTION public.get_platform_kv_public(_key text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT value
  FROM public.platform_settings_kv
  WHERE key = _key
    AND key IN ('wa_per_message_rate')
$$;

REVOKE ALL ON FUNCTION public.get_platform_kv_public(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_platform_kv_public(text) TO authenticated, anon;

-- =====================================================================
-- 2) online_orders.rider_payout: hide from customers via column revoke,
--    expose to owners/riders/entry/admins through a definer view
-- =====================================================================
REVOKE SELECT (rider_payout) ON public.online_orders FROM anon;
REVOKE SELECT (rider_payout) ON public.online_orders FROM authenticated;

-- Internal-use view; access is gated via WHERE clause (security definer behavior)
CREATE OR REPLACE VIEW public.online_orders_full AS
  SELECT o.*
  FROM public.online_orders o
  WHERE
    owns_restaurant(o.restaurant_id)
    OR (o.rider_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.riders rd
        WHERE rd.id = o.rider_id AND rd.user_id = auth.uid()))
    OR (o.entry_user_id IS NOT NULL AND o.entry_user_id IN (
        SELECT eu.id FROM public.entry_users eu WHERE eu.user_id = auth.uid()))
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'super_admin'::app_role);

REVOKE ALL ON public.online_orders_full FROM PUBLIC;
GRANT SELECT ON public.online_orders_full TO authenticated;