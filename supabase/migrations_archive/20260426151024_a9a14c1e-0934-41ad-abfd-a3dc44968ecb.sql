-- Security Hardening — Option A
-- Restrict anonymous access to the restaurants table so sensitive
-- columns (alert_email, bkash_number, nagad_number, etc.) are no
-- longer exposed publicly. Anonymous customers continue to use the
-- safe public view `restaurants_public` (already used by every
-- customer-facing page).

DROP POLICY IF EXISTS "Public read approved restaurants" ON public.restaurants;

CREATE POLICY "Authenticated read approved restaurants"
  ON public.restaurants
  FOR SELECT
  TO authenticated
  USING (is_approved = true AND is_suspended = false);

GRANT SELECT ON public.restaurants_public TO anon, authenticated;