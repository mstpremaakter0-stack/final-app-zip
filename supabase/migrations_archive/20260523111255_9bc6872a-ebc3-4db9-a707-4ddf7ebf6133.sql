
-- 1. customer_accounts
DROP POLICY IF EXISTS "Public read customer accounts" ON public.customer_accounts;
CREATE POLICY "Own customer account by email"
ON public.customer_accounts FOR SELECT TO authenticated
USING (lower(email) = lower(coalesce((auth.jwt() ->> 'email')::text, '')));

CREATE OR REPLACE FUNCTION public.customer_account_lookup_by_email(_email text)
RETURNS TABLE (id uuid, email text, phone text, name text, marketing_consent boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, email, phone, name, marketing_consent
  FROM public.customer_accounts WHERE lower(email) = lower(_email) LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.customer_account_lookup_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.customer_account_lookup_by_email(text) TO anon, authenticated;

-- 2. customer_checkins
DROP POLICY IF EXISTS "Public update checkins" ON public.customer_checkins;

-- 3. green_actions
DROP POLICY IF EXISTS "green public read" ON public.green_actions;
CREATE POLICY "green super admin read" ON public.green_actions FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE OR REPLACE FUNCTION public.green_actions_for_phone(_phone text)
RETURNS SETOF public.green_actions
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.green_actions WHERE phone = _phone ORDER BY created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.green_actions_for_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.green_actions_for_phone(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.green_points_balance_for_phone(_phone text)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(points_awarded),0)::int FROM public.green_actions
  WHERE phone = _phone AND redeemed_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.green_points_balance_for_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.green_points_balance_for_phone(text) TO anon, authenticated;

-- 4. online_order_reviews
DROP POLICY IF EXISTS "oor_select_all" ON public.online_order_reviews;

CREATE POLICY "oor_select_owner_admin_self" ON public.online_order_reviews FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR user_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = online_order_reviews.restaurant_id AND r.owner_id = auth.uid())
);

CREATE OR REPLACE FUNCTION public.online_order_reviews_for_restaurant(_restaurant_id uuid, _limit int DEFAULT 50)
RETURNS TABLE (
  id uuid, restaurant_id uuid, online_order_id uuid,
  rating integer, rider_rating integer,
  food_quality smallint, packaging smallint, portion smallint, value smallint,
  comment text, rider_comment text, photo_urls text[], food_names text[], created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, restaurant_id, online_order_id, rating, rider_rating,
         food_quality, packaging, portion, value, comment, rider_comment,
         photo_urls, food_names, created_at
  FROM public.online_order_reviews
  WHERE restaurant_id = _restaurant_id AND hidden = false
  ORDER BY created_at DESC
  LIMIT GREATEST(LEAST(_limit, 200), 1);
$$;
REVOKE ALL ON FUNCTION public.online_order_reviews_for_restaurant(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.online_order_reviews_for_restaurant(uuid, int) TO anon, authenticated;

-- 5. online_orders
DROP POLICY IF EXISTS "Public can view online orders" ON public.online_orders;

CREATE POLICY "oo_select_customer_owner_rider_admin"
ON public.online_orders FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR user_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = online_orders.restaurant_id AND r.owner_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = online_orders.rider_id AND rd.user_id = auth.uid())
);

CREATE OR REPLACE FUNCTION public.get_online_order_tracking(_order_code text)
RETURNS TABLE (
  order_code text, status online_order_status, restaurant_id uuid,
  fulfillment_type text, created_at timestamptz, updated_at timestamptz,
  rider_assigned_at timestamptz, picked_up_at timestamptz, on_the_way_at timestamptz, delivered_at timestamptz,
  rider_lat numeric, rider_lng numeric, rider_eta_minutes integer,
  total numeric, items jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT order_code, status, restaurant_id, fulfillment_type, created_at, updated_at,
         rider_assigned_at, picked_up_at, on_the_way_at, delivered_at,
         rider_lat, rider_lng, rider_eta_minutes, total, items
  FROM public.online_orders WHERE order_code = _order_code LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_online_order_tracking(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_online_order_tracking(text) TO anon, authenticated;

-- 6. order_messages
DROP POLICY IF EXISTS "public read order messages" ON public.order_messages;
DROP POLICY IF EXISTS "public update order messages read flags" ON public.order_messages;

CREATE POLICY "om_select_participants" ON public.order_messages FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.online_orders o WHERE o.id = order_messages.online_order_id
    AND (o.user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = o.restaurant_id AND r.owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = o.rider_id AND rd.user_id = auth.uid()))
  )
);

CREATE POLICY "om_update_participants" ON public.order_messages FOR UPDATE TO authenticated
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.online_orders o WHERE o.id = order_messages.online_order_id
    AND (o.user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = o.restaurant_id AND r.owner_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = o.rider_id AND rd.user_id = auth.uid()))
  )
);

-- 7. platform_settings
DROP POLICY IF EXISTS "Authenticated read platform_settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Public read platform_settings" ON public.platform_settings;

CREATE POLICY "ps_super_admin_read" ON public.platform_settings FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE OR REPLACE FUNCTION public.get_platform_settings_public()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT to_jsonb(t) - 'fb_capi_access_token' - 'fb_capi_test_code'
         - 'rider_api_key' - 'bkash_api_username' - 'bkash_api_password'
         - 'bkash_app_key' - 'bkash_app_secret'
  FROM (SELECT * FROM public.platform_settings WHERE id = 1) t;
$$;
REVOKE ALL ON FUNCTION public.get_platform_settings_public() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_platform_settings_public() TO anon, authenticated;

-- 8. referrals / referral_codes
DROP POLICY IF EXISTS "ref public read" ON public.referrals;
DROP POLICY IF EXISTS "refcode public read" ON public.referral_codes;

CREATE POLICY "ref super admin read" ON public.referrals FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));
CREATE POLICY "refcode super admin read" ON public.referral_codes FOR SELECT TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE OR REPLACE FUNCTION public.referral_code_for_phone(_phone text)
RETURNS public.referral_codes LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.referral_codes WHERE phone = _phone LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.referral_code_for_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.referral_code_for_phone(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.referrals_for_phone(_phone text)
RETURNS SETOF public.referrals LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.referrals WHERE referrer_phone = _phone ORDER BY created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.referrals_for_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.referrals_for_phone(text) TO anon, authenticated;

-- 9. riders
DROP POLICY IF EXISTS "Public reads approved riders" ON public.riders;

CREATE POLICY "riders_self_owner_admin_read" ON public.riders FOR SELECT TO authenticated
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.online_orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    WHERE o.rider_id = riders.id AND r.owner_id = auth.uid()
  )
);

CREATE OR REPLACE VIEW public.riders_public
WITH (security_invoker = off) AS
SELECT id, name, vehicle_type, rating, total_ratings, total_deliveries,
       is_online, is_active, verification_status, tier
FROM public.riders
WHERE is_active = true AND verification_status = 'approved';
GRANT SELECT ON public.riders_public TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_rider_public_for_order(_order_code text)
RETURNS TABLE (id uuid, name text, vehicle_type text, rating numeric, total_deliveries integer, is_online boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT rd.id, rd.name, rd.vehicle_type, rd.rating, rd.total_deliveries, rd.is_online
  FROM public.online_orders o JOIN public.riders rd ON rd.id = o.rider_id
  WHERE o.order_code = _order_code LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_rider_public_for_order(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rider_public_for_order(text) TO anon, authenticated;
