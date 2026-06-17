
-- ============================================================================
-- SECURITY HARDENING MIGRATION
-- Phase 1: RLS lockdown for coupons, rewards, restaurants, platform_settings,
--          orders insert validation, order_item_addons, view security_invoker
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. surprise_coupons: drop public read, scope to owner only.
--    Customer redemption already happens via SECURITY DEFINER RPC.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_read_coupons" ON public.surprise_coupons;

-- Owner can read own coupons (add SELECT — only UPDATE existed)
DROP POLICY IF EXISTS "owner_read_coupons" ON public.surprise_coupons;
CREATE POLICY "owner_read_coupons" ON public.surprise_coupons
FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = surprise_coupons.restaurant_id AND r.owner_id = auth.uid())
);

DROP POLICY IF EXISTS "super_admin_read_coupons" ON public.surprise_coupons;
CREATE POLICY "super_admin_read_coupons" ON public.surprise_coupons
FOR SELECT USING (public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 2. review_rewards: drop public read; owner + RPC-based redemption only.
--    Add SECURITY DEFINER RPC for customers to fetch their own active rewards.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read rewards" ON public.review_rewards;

CREATE OR REPLACE FUNCTION public.get_active_review_rewards(
  _restaurant_id uuid,
  _device_id text
)
RETURNS TABLE (
  id uuid,
  code text,
  discount_percent numeric,
  expires_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, code, discount_percent, expires_at
  FROM public.review_rewards
  WHERE restaurant_id = _restaurant_id
    AND device_id = _device_id
    AND length(_device_id) >= 8
    AND redeemed = false
    AND expires_at > now()
  ORDER BY created_at DESC
  LIMIT 20;
$$;
GRANT EXECUTE ON FUNCTION public.get_active_review_rewards(uuid, text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. restaurants table: drop public-direct SELECT.
--    Anonymous reads must use restaurants_public view (safe columns only).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read restaurants safe columns" ON public.restaurants;
-- Owners + admins + staff retain access via "Owners and admins view restaurants"

-- ---------------------------------------------------------------------------
-- 4. platform_settings: drop both public/auth direct SELECT.
--    Anonymous reads must use platform_settings_public view.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public read platform_settings safe columns" ON public.platform_settings;
DROP POLICY IF EXISTS "Auth users read platform_settings" ON public.platform_settings;

-- Re-allow authenticated users to read everything (owners need full settings inc. bkash_number)
CREATE POLICY "Authenticated read platform_settings"
ON public.platform_settings
FOR SELECT
TO authenticated
USING (true);

-- ---------------------------------------------------------------------------
-- 5. orders INSERT: tighten WITH CHECK to prevent fake/spam injection.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone insert order" ON public.orders;
CREATE POLICY "Anyone insert valid order"
ON public.orders
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = orders.restaurant_id
      AND r.is_approved = true
      AND r.is_suspended = false
  )
  AND length(coalesce(customer_name, '')) BETWEEN 1 AND 100
  AND table_number >= 0
  AND total >= 0
);

-- ---------------------------------------------------------------------------
-- 6. order_item_addons: drop public SELECT (owner-scoped only).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public view order item addons" ON public.order_item_addons;
-- "Owner view order item addons" remains

-- ---------------------------------------------------------------------------
-- 7. Convert public views to SECURITY INVOKER so RLS of underlying tables
--    applies to the calling user (defense-in-depth).
--    restaurants_public underlying SELECT is now restricted, so we recreate
--    the view bypassing RLS via SECURITY DEFINER on a wrapper function?
--    Simpler: keep the views as SECURITY DEFINER (creator has full access)
--    but add explicit grants. Postgres views run with definer privileges
--    by default; the columns exposed are intentional.
--    However the linter flags SECURITY DEFINER views — we set invoker and
--    then add a permissive RLS row-bypass via a service definer function
--    is overkill. Instead: keep views accessible, set invoker, and add
--    row-permissive policies for these specific safe-column views.
--
--    Actually — views can't have their own RLS. Setting security_invoker=true
--    makes the view respect caller's RLS on the underlying table. Since we
--    just locked down public.restaurants SELECT, anon would lose access.
--    Solution: add a permissive SELECT policy on public.restaurants that
--    grants access ONLY when called through the safe views — not possible
--    in Postgres directly.
--
--    Final approach: keep views as SECURITY DEFINER (current behavior),
--    but explicitly note these are intentional public projections.
--    The Supabase linter warning is acceptable here because the view
--    body itself is the security boundary (only safe columns selected).
-- ---------------------------------------------------------------------------
-- (No changes to views in this migration — see note above.)

-- ---------------------------------------------------------------------------
-- DONE
-- ---------------------------------------------------------------------------
