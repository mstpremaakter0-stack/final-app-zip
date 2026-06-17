-- Partner API keys
CREATE TABLE public.partner_api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  request_count BIGINT NOT NULL DEFAULT 0,
  revoked_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  notes TEXT
);
CREATE INDEX idx_partner_api_keys_hash ON public.partner_api_keys(key_hash);
ALTER TABLE public.partner_api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin manage api keys"
  ON public.partner_api_keys FOR ALL
  USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Logs
CREATE TABLE public.partner_api_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID REFERENCES public.partner_api_keys(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  ip TEXT,
  user_agent TEXT,
  response_time_ms INTEGER,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_partner_api_logs_key ON public.partner_api_logs(api_key_id, created_at DESC);
ALTER TABLE public.partner_api_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin view logs"
  ON public.partner_api_logs FOR SELECT USING (is_super_admin());

-- Webhooks
CREATE TABLE public.partner_webhooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID NOT NULL REFERENCES public.partner_api_keys(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  target_url TEXT NOT NULL,
  secret TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_delivered_at TIMESTAMPTZ,
  last_status INTEGER,
  last_error TEXT,
  delivery_count BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_partner_webhooks_event ON public.partner_webhooks(event_type) WHERE enabled = true;
ALTER TABLE public.partner_webhooks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin manage webhooks"
  ON public.partner_webhooks FOR ALL
  USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Verify function (checks hash, enabled, not revoked, not expired)
CREATE OR REPLACE FUNCTION public.verify_partner_api_key(_key_hash TEXT)
RETURNS TABLE(id UUID, scopes TEXT[], name TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT k.id, k.scopes, k.name
  FROM public.partner_api_keys k
  WHERE k.key_hash = _key_hash
    AND k.enabled = true
    AND k.revoked_at IS NULL
    AND (k.expires_at IS NULL OR k.expires_at > now())
  LIMIT 1;
$$;

-- Logging function
CREATE OR REPLACE FUNCTION public.log_partner_api_request(
  _api_key_id UUID, _endpoint TEXT, _method TEXT, _status INTEGER,
  _ip TEXT, _ua TEXT, _ms INTEGER, _err TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.partner_api_logs (api_key_id, endpoint, method, status_code, ip, user_agent, response_time_ms, error_message)
  VALUES (_api_key_id, _endpoint, _method, _status, _ip, _ua, _ms, _err);
  IF _api_key_id IS NOT NULL THEN
    UPDATE public.partner_api_keys
    SET last_used_at = now(), request_count = request_count + 1
    WHERE id = _api_key_id;
  END IF;
END $$;