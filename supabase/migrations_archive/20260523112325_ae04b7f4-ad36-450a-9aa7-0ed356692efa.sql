ALTER TABLE public.rider_settlement_requests REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.rider_settlement_requests';
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;