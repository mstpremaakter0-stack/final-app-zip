
-- 1) Restrict sensitive columns on restaurants
REVOKE SELECT (fb_capi_access_token) ON public.restaurants FROM anon, authenticated;
REVOKE SELECT (alert_email, alert_whatsapp) ON public.restaurants FROM anon;

-- 2) Make delivery-proofs bucket private
UPDATE storage.buckets SET public = false WHERE id = 'delivery-proofs';

-- 3) Lock down realtime broadcast/presence (postgres_changes uses table RLS instead)
ALTER TABLE IF EXISTS realtime.messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='deny_all_broadcast_presence') THEN
    DROP POLICY "deny_all_broadcast_presence" ON realtime.messages;
  END IF;
END $$;

CREATE POLICY "deny_all_broadcast_presence"
ON realtime.messages
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);
