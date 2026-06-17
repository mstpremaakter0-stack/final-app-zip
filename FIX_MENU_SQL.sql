-- ============================================
-- Customer menu na asha thik korar SQL
-- ============================================
-- Apnar Supabase Dashboard → SQL Editor e jan
-- (https://supabase.com/dashboard/project/jghyehzdzxogluzvjmmf/sql/new)
-- ei puro file copy kore paste korun, tarpor "Run" diye din.
-- ============================================

-- 1. Logged-out customer (QR scan kora visitor) ke approved restaurants dekhar permission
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

-- 2. Sob public table ar view-e anon + authenticated read access
DO $$
DECLARE
  v_name text;
BEGIN
  FOR v_name IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_name);
  END LOOP;

  FOR v_name IN
    SELECT viewname FROM pg_views WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_name);
  END LOOP;
END $$;

-- 3. Authenticated user (login kora) ke write permission
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- 4. Anon (logged-out customer) ke khali order related table-e write permission
DO $$
BEGIN
  -- ei tables thakle grant korbe, na thakle skip
  BEGIN GRANT INSERT ON public.orders TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.order_items TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.order_item_addons TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.customer_profiles TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.customer_location_pings TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.customer_reviews TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.customer_surveys TO anon; EXCEPTION WHEN undefined_table THEN END;
  BEGIN GRANT INSERT ON public.music_votes TO anon; EXCEPTION WHEN undefined_table THEN END;
END $$;

-- 5. Future tables-e default permission
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT INSERT, UPDATE, DELETE ON TABLES TO authenticated;

-- 6. PostgREST schema cache reload
NOTIFY pgrst, 'reload schema';
NOTIFY pgrst, 'reload config';

-- ============================================
-- Done! Ekhon apnar app-e gie menu test korun.
-- ============================================
