-- Anonymous customers (QR scans) need to read approved restaurants via the
-- restaurants_public view (security_invoker). Without this policy, the view
-- returns 0 rows for anon and the menu page shows "Restaurant not found".
-- Private columns (owner_phone, bkash_number, etc.) are NOT exposed by the
-- public view, so this stays safe.
CREATE POLICY "Public read approved restaurants"
ON public.restaurants FOR SELECT
TO anon, authenticated
USING (is_approved = true AND is_suspended = false);