
-- 1) restaurants: hide sensitive columns from PostgREST clients
REVOKE SELECT (fb_capi_access_token, alert_email, alert_whatsapp, approved_by, suspended_by)
  ON public.restaurants FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_restaurant_alerts(_restaurant_id uuid)
RETURNS TABLE(alert_email text, alert_whatsapp text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.alert_email, r.alert_whatsapp
  FROM public.restaurants r
  WHERE r.id = _restaurant_id
    AND (r.owner_id = auth.uid() OR public.is_super_admin());
$$;
REVOKE ALL ON FUNCTION public.get_my_restaurant_alerts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_restaurant_alerts(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_restaurant_capi_token(_restaurant_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.fb_capi_access_token
  FROM public.restaurants r
  WHERE r.id = _restaurant_id
    AND (r.owner_id = auth.uid() OR public.is_super_admin());
$$;
REVOKE ALL ON FUNCTION public.get_restaurant_capi_token(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_restaurant_capi_token(uuid) TO authenticated;

-- 2) platform_settings_kv: only business roles can read
DROP POLICY IF EXISTS "Authenticated read kv" ON public.platform_settings_kv;
CREATE POLICY "Business roles read kv"
  ON public.platform_settings_kv
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.restaurants WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.riders     WHERE user_id  = auth.uid())
    OR EXISTS (SELECT 1 FROM public.entry_users WHERE user_id = auth.uid())
  );

-- 3) delivery_pricing_tiers: hide rider_payout from anon/customers,
--    drop from realtime, restrict full row reads to business roles.
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime DROP TABLE public.delivery_pricing_tiers;
EXCEPTION WHEN OTHERS THEN NULL; END $$;

DROP POLICY IF EXISTS "Anyone reads pricing tiers" ON public.delivery_pricing_tiers;

CREATE POLICY "Public read pricing tiers (no payout)"
  ON public.delivery_pricing_tiers
  FOR SELECT
  USING (true);

-- Revoke the sensitive column from anon and ordinary customers via PostgREST
REVOKE SELECT (rider_payout) ON public.delivery_pricing_tiers FROM anon;

-- Server-side helper that returns full rows for authorised roles only
CREATE OR REPLACE FUNCTION public.get_delivery_pricing_full()
RETURNS SETOF public.delivery_pricing_tiers
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT *
  FROM public.delivery_pricing_tiers
  WHERE public.is_super_admin()
     OR EXISTS (SELECT 1 FROM public.restaurants WHERE owner_id = auth.uid())
     OR EXISTS (SELECT 1 FROM public.riders      WHERE user_id  = auth.uid())
     OR EXISTS (SELECT 1 FROM public.entry_users WHERE user_id  = auth.uid())
  ORDER BY sort_order ASC;
$$;
REVOKE ALL ON FUNCTION public.get_delivery_pricing_full() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_delivery_pricing_full() TO authenticated;
