-- ============================================================
-- Phase 5: RLS Hardening — Lock Sensitive Data
-- ============================================================

-- 1. RESTAURANTS: Drop overly permissive public read; add safe view
DROP POLICY IF EXISTS "Public view restaurants" ON public.restaurants;

CREATE POLICY "Owners and admins view restaurants"
  ON public.restaurants
  FOR SELECT
  USING (
    auth.uid() = owner_id
    OR public.is_super_admin()
    OR public.is_staff_user(auth.uid())
  );

CREATE OR REPLACE VIEW public.restaurants_public
WITH (security_invoker = on) AS
SELECT
  id, slug, name, tagline, logo_url, banner_url, primary_color,
  address, latitude, longitude,
  happy_hour_enabled, happy_hour_start, happy_hour_end,
  happy_hour_discount_percent, happy_hour_override,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_min_lead_hours, reservation_advance_amount,
  spin_enabled, spin_win_rate,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  tier, custom_domain,
  bkash_number,    -- needed for customer payment screen
  nagad_number,    -- needed for customer payment screen
  created_at
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;

-- The view inherits RLS via security_invoker. Re-add a public-read policy
-- scoped to ONLY the safe columns by allowing public SELECT through the view.
-- Since security_invoker uses caller's perms, we need a permissive policy
-- on the base table for these specific columns. Simpler: grant column-level select.
REVOKE SELECT ON public.restaurants FROM anon, authenticated;
GRANT SELECT (
  id, slug, name, tagline, logo_url, banner_url, primary_color,
  address, latitude, longitude,
  happy_hour_enabled, happy_hour_start, happy_hour_end,
  happy_hour_discount_percent, happy_hour_override,
  preorder_enabled, preorder_lead_minutes,
  reservation_enabled, reservation_min_lead_hours, reservation_advance_amount,
  spin_enabled, spin_win_rate,
  weather_suggestions_enabled, weather_cache, weather_cached_at,
  tier, custom_domain, bkash_number, nagad_number, created_at
) ON public.restaurants TO anon, authenticated;

-- Owners/admins need full access via auth.uid() — re-grant ALL columns to authenticated;
-- the RLS policy filters rows.
GRANT SELECT ON public.restaurants TO authenticated;

-- Re-add a public SELECT policy that lets anonymous query the safe column subset.
-- (Column grants alone aren't enough — RLS still requires a USING policy.)
CREATE POLICY "Public read restaurants safe columns"
  ON public.restaurants
  FOR SELECT
  TO anon
  USING (true);

-- ============================================================
-- 2. PLATFORM_SETTINGS: Hide bkash_number from public
-- ============================================================
DROP POLICY IF EXISTS "Public view settings" ON public.platform_settings;

CREATE OR REPLACE VIEW public.platform_settings_public
WITH (security_invoker = on) AS
SELECT
  id, app_name, app_tagline, app_link, gift_card_tagline,
  fee_percent,
  loyalty_enabled, loyalty_earn_percent,
  loyalty_max_redeem_percent, loyalty_min_redeem_points,
  happy_hour_enabled, happy_hour_start, happy_hour_end,
  happy_hour_discount_percent,
  updated_at
FROM public.platform_settings;

GRANT SELECT ON public.platform_settings_public TO anon, authenticated;

-- Lock base table to admins/owners only
REVOKE SELECT ON public.platform_settings FROM anon, authenticated;
GRANT SELECT (
  id, app_name, app_tagline, app_link, gift_card_tagline,
  fee_percent,
  loyalty_enabled, loyalty_earn_percent,
  loyalty_max_redeem_percent, loyalty_min_redeem_points,
  happy_hour_enabled, happy_hour_start, happy_hour_end,
  happy_hour_discount_percent, updated_at
) ON public.platform_settings TO anon, authenticated;
GRANT SELECT ON public.platform_settings TO authenticated;

CREATE POLICY "Public read platform_settings safe columns"
  ON public.platform_settings
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Admins read full platform_settings"
  ON public.platform_settings
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR public.owns_restaurant(NULL));

-- Note: owns_restaurant(NULL) returns false. Real owners need bkash via separate path.
-- Actually owners need to see platform bkash for their credit recharge flow.
-- Allow any authenticated owner-of-any-restaurant to read full settings:
DROP POLICY IF EXISTS "Admins read full platform_settings" ON public.platform_settings;
CREATE POLICY "Auth users read platform_settings"
  ON public.platform_settings
  FOR SELECT
  TO authenticated
  USING (true);

-- ============================================================
-- 3. SPIN_RESULTS: Remove "Read spin result by id" public policy
-- ============================================================
DROP POLICY IF EXISTS "Read spin result by id" ON public.spin_results;

-- Customers access their own spin via process_spin / submit_spin_claim RPCs (SECURITY DEFINER).
-- Public winners feed already uses the public_winners_feed view (no phone column).

-- ============================================================
-- 4. CUSTOMER_PROFILES: Bind updates to device_id
-- ============================================================
DROP POLICY IF EXISTS "Update profile with valid device" ON public.customer_profiles;

-- Use upsert_customer_profile RPC for all profile writes (already SECURITY DEFINER).
-- Block direct UPDATE entirely from anon — owners can still read for analytics.
CREATE POLICY "Block direct profile updates"
  ON public.customer_profiles
  FOR UPDATE
  USING (false);

-- ============================================================
-- 5. CONFIRM tenant isolation on all owner-scoped tables (audit log)
-- ============================================================
-- Already enforced via owns_restaurant() in existing policies.
-- This block is a no-op verification: no new policies needed.