DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'online_orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.online_orders;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'entry_wallet_transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.entry_wallet_transactions;
  END IF;
END $$;

ALTER TABLE public.online_orders REPLICA IDENTITY FULL;
ALTER TABLE public.entry_wallet_transactions REPLICA IDENTITY FULL;