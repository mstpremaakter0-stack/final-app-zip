-- Schedule daily-cash-close at 17:59 UTC (11:59 PM Bangladesh time)
-- Add unique constraint for upsert-by-day if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'daily_cash_reports_restaurant_date_unique'
  ) THEN
    ALTER TABLE public.daily_cash_reports
      ADD CONSTRAINT daily_cash_reports_restaurant_date_unique
      UNIQUE (restaurant_id, report_date);
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net  WITH SCHEMA extensions;

-- Remove existing job if present
DO $$
DECLARE jid bigint;
BEGIN
  SELECT jobid INTO jid FROM cron.job WHERE jobname = 'daily-cash-close-bd-2359';
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;
END $$;

-- Schedule: 17:59 UTC daily = 23:59 BD time
SELECT cron.schedule(
  'daily-cash-close-bd-2359',
  '59 17 * * *',
  $$
  SELECT net.http_post(
    url := 'https://dnkwjbnfnegmltxldwjx.supabase.co/functions/v1/daily-cash-close',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRua3dqYm5mbmVnbWx0eGxkd2p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzODMxMTIsImV4cCI6MjA5MTk1OTExMn0.84THsQ65RfbMHiM8VjXZMMX1q8sGdyODboCkvabBMpQ'
    ),
    body := '{}'::jsonb
  );
  $$
);