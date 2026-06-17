
-- 1. user_devices table for device login tracking
CREATE TABLE public.user_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  device_fingerprint text NOT NULL,
  device_name text,
  user_agent text,
  ip_address text,
  platform text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, device_fingerprint)
);

CREATE INDEX idx_user_devices_user ON public.user_devices(user_id, last_seen_at DESC);

ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own devices" ON public.user_devices
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own devices" ON public.user_devices
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own devices" ON public.user_devices
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own devices" ON public.user_devices
  FOR DELETE USING (auth.uid() = user_id);

-- 2. rate_limit_buckets table + function (basic, ad-hoc)
CREATE TABLE public.rate_limit_buckets (
  bucket_key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX idx_rate_limit_window ON public.rate_limit_buckets(window_start);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;
-- No policies = no client access; only SECURITY DEFINER function can use it.

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _key text,
  _max_requests integer DEFAULT 10,
  _window_seconds integer DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _window_start timestamptz;
  _current_count integer;
BEGIN
  _window_start := date_trunc('minute', now()) - (extract(second from now())::int / _window_seconds) * (_window_seconds || ' seconds')::interval;
  _window_start := now() - (_window_seconds || ' seconds')::interval;

  -- Clean old buckets occasionally
  DELETE FROM public.rate_limit_buckets WHERE window_start < now() - interval '1 hour';

  -- Count requests in window
  SELECT COALESCE(SUM(count), 0) INTO _current_count
  FROM public.rate_limit_buckets
  WHERE bucket_key = _key AND window_start > _window_start;

  IF _current_count >= _max_requests THEN
    RETURN false;
  END IF;

  -- Increment current bucket (1-minute granularity)
  INSERT INTO public.rate_limit_buckets (bucket_key, window_start, count)
  VALUES (_key, date_trunc('minute', now()), 1)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET count = rate_limit_buckets.count + 1;

  RETURN true;
END;
$$;

-- 3. Suspicious orders view
CREATE OR REPLACE VIEW public.suspicious_online_orders
WITH (security_invoker=true)
AS
WITH phone_stats AS (
  SELECT
    restaurant_id,
    customer_phone,
    COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_count,
    COUNT(*) FILTER (WHERE status = 'pending' AND created_at > now() - interval '24 hours') AS pending_24h,
    COUNT(*) AS total_count,
    MAX(created_at) AS last_order_at
  FROM public.online_orders
  WHERE created_at > now() - interval '30 days'
    AND customer_phone IS NOT NULL
  GROUP BY restaurant_id, customer_phone
)
SELECT
  ps.restaurant_id,
  ps.customer_phone,
  ps.cancelled_count,
  ps.pending_24h,
  ps.total_count,
  ps.last_order_at,
  CASE
    WHEN ps.cancelled_count >= 3 THEN 'high'
    WHEN ps.pending_24h >= 5 THEN 'high'
    WHEN ps.cancelled_count >= 2 OR ps.pending_24h >= 3 THEN 'medium'
    ELSE 'low'
  END AS risk_level,
  CASE
    WHEN ps.cancelled_count >= 3 THEN 'বেশি cancel order'
    WHEN ps.pending_24h >= 5 THEN '২৪ ঘন্টায় ৫+ pending order'
    WHEN ps.cancelled_count >= 2 THEN '২+ cancel order'
    WHEN ps.pending_24h >= 3 THEN '৩+ pending order আজ'
    ELSE 'normal'
  END AS reason
FROM phone_stats ps
WHERE ps.cancelled_count >= 2 OR ps.pending_24h >= 3;
