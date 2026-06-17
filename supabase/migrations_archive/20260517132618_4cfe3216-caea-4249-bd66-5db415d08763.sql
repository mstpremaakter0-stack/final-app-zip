ALTER TABLE public.restaurants REPLICA IDENTITY FULL;
ALTER TABLE public.menu_items REPLICA IDENTITY FULL;
ALTER TABLE public.online_orders REPLICA IDENTITY FULL;
ALTER TABLE public.online_coupons REPLICA IDENTITY FULL;
ALTER TABLE public.restaurant_admin_coupons REPLICA IDENTITY FULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='online_coupons') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.online_coupons';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='restaurant_admin_coupons') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurant_admin_coupons';
  END IF;
END $$;