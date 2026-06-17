-- Grant SELECT on all public tables and views to anon & authenticated.
-- RLS policies still control which rows each role can see, but table-level
-- GRANT is required for PostgREST to expose the table at all.

DO $$
DECLARE
  v_name text;
BEGIN
  -- All tables in public schema
  FOR v_name IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_name);
  END LOOP;

  -- All views in public schema
  FOR v_name IN
    SELECT viewname FROM pg_views WHERE schemaname = 'public'
  LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', v_name);
  END LOOP;
END $$;

-- Also grant INSERT/UPDATE/DELETE on tables that need write access from app
-- (RLS still controls who can actually write)
GRANT INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT INSERT ON public.orders, public.order_items, public.order_item_addons,
                public.customer_profiles, public.customer_location_pings,
                public.customer_reviews, public.customer_surveys,
                public.music_votes TO anon;

-- Future tables get the same defaults
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT INSERT, UPDATE, DELETE ON TABLES TO authenticated;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';