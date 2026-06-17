-- Re-create the public read policy explicitly for anon role only
-- (some PostgREST versions evaluate multi-role policies oddly when other policies have function calls)
DROP POLICY IF EXISTS "Public read approved restaurants" ON public.restaurants;
DROP POLICY IF EXISTS "Anon read approved restaurants" ON public.restaurants;

CREATE POLICY "Anon read approved restaurants"
  ON public.restaurants
  AS PERMISSIVE
  FOR SELECT
  TO anon
  USING (is_approved = true AND is_suspended = false);

CREATE POLICY "Auth read approved restaurants v2"
  ON public.restaurants
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (is_approved = true AND is_suspended = false);

NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';