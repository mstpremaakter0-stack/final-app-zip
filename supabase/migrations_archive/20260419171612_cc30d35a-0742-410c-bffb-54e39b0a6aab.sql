ALTER TABLE public.reservations REPLICA IDENTITY FULL;
ALTER TABLE public.spin_results REPLICA IDENTITY FULL;
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.spin_results; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;