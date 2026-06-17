SELECT cron.schedule(
  'archive-old-orders-weekly',
  '0 3 * * 0',
  $$
  SELECT net.http_post(
    url := 'https://dnkwjbnfnegmltxldwjx.supabase.co/functions/v1/archive-old-orders',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRua3dqYm5mbmVnbWx0eGxkd2p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzODMxMTIsImV4cCI6MjA5MTk1OTExMn0.84THsQ65RfbMHiM8VjXZMMX1q8sGdyODboCkvabBMpQ'
    ),
    body := jsonb_build_object('triggered_at', now())
  );
  $$
);