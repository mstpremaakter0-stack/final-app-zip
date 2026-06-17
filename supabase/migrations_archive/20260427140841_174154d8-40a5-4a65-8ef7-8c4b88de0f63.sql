-- Allow anonymous (logged-out) customers to read approved, non-suspended restaurants
-- This is required for QR-scanning customers to see the menu
DROP POLICY IF EXISTS "Public read approved restaurants" ON public.restaurants;
CREATE POLICY "Public read approved restaurants"
  ON public.restaurants
  FOR SELECT
  TO anon, authenticated
  USING (is_approved = true AND is_suspended = false);

-- Ensure anon/authenticated can read all *_public views
DO $$
DECLARE
  v_name text;
BEGIN
  FOR v_name IN
    SELECT table_name FROM information_schema.views
    WHERE table_schema = 'public' AND table_name LIKE '%_public'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_name);
  END LOOP;
END $$;