
-- ============ 1. online_orders: drop blanket public SELECT ============
DROP POLICY IF EXISTS "Public can track online order by code" ON public.online_orders;

-- ============ 2. entry_referrals: drop blanket public SELECT + add owner read ============
DROP POLICY IF EXISTS "Public reads referral by code" ON public.entry_referrals;

CREATE POLICY "Entry user reads own referrals"
ON public.entry_referrals
FOR SELECT
USING (
  referrer_entry_user_id IN (
    SELECT id FROM public.entry_users WHERE user_id = auth.uid()
  )
  OR referee_entry_user_id IN (
    SELECT id FROM public.entry_users WHERE user_id = auth.uid()
  )
);

-- ============ 3. order_messages: tighten INSERT with participant check ============
DROP POLICY IF EXISTS "public insert order messages" ON public.order_messages;

CREATE POLICY "om_insert_participants"
ON public.order_messages
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.online_orders o
    WHERE o.id = order_messages.online_order_id
      AND o.restaurant_id = order_messages.restaurant_id
      AND (
        -- authenticated participants
        (auth.uid() IS NOT NULL AND (
          o.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = o.restaurant_id AND r.owner_id = auth.uid())
          OR EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = o.rider_id AND rd.user_id = auth.uid())
        ))
        -- anonymous customer (existing product behavior — order page chat)
        OR (auth.uid() IS NULL AND sender_role = 'customer')
      )
  )
);

-- ============ 4. platform_settings_kv: authenticated-only read ============
DROP POLICY IF EXISTS "Public read kv" ON public.platform_settings_kv;

CREATE POLICY "Authenticated read kv"
ON public.platform_settings_kv
FOR SELECT
TO authenticated
USING (true);

-- ============ 5. rate_limit_buckets: explicit deny-all (RLS enabled, no policies) ============
CREATE POLICY "Deny direct access to rate_limit_buckets"
ON public.rate_limit_buckets
FOR ALL
USING (false)
WITH CHECK (false);

-- ============ 6. delivery-proofs bucket: ownership-scoped SELECT ============
DROP POLICY IF EXISTS "Public can view delivery proofs" ON storage.objects;

CREATE POLICY "Delivery proofs visible to order participants"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'delivery-proofs'
  AND (
    is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.online_orders o
      WHERE o.delivery_proof_url LIKE '%' || storage.objects.name
        AND (
          o.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = o.restaurant_id AND r.owner_id = auth.uid())
          OR EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = o.rider_id AND rd.user_id = auth.uid())
        )
    )
  )
);

-- ============ 7. Trending items aggregate RPC (replaces anonymous online_orders SELECT) ============
CREATE OR REPLACE FUNCTION public.get_public_trending_items(_restaurant_ids uuid[], _days int)
RETURNS TABLE(menu_item_id uuid, score bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (item->>'menu_item_id')::uuid AS menu_item_id,
         COUNT(*)::bigint AS score
  FROM public.online_orders o,
       LATERAL jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) item
  WHERE o.restaurant_id = ANY(_restaurant_ids)
    AND o.status <> 'cancelled'
    AND o.created_at > now() - make_interval(days => GREATEST(_days, 1))
    AND item ? 'menu_item_id'
  GROUP BY (item->>'menu_item_id')::uuid
  ORDER BY score DESC
  LIMIT 200;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_trending_items(uuid[], int) TO anon, authenticated;

-- ============ 8. Fix mutable search_path on remaining custom functions ============
ALTER FUNCTION public._haversine_km(double precision, double precision, double precision, double precision)
  SET search_path = public;

ALTER FUNCTION public.set_online_order_timestamps()
  SET search_path = public;
