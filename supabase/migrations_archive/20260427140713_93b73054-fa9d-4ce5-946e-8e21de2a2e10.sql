-- Grant read access to anon and authenticated roles for public views
-- This was missing in the new project, causing customer menu to appear empty

GRANT SELECT ON public.restaurants_public TO anon, authenticated;

-- Also grant for any other *_public views that exist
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