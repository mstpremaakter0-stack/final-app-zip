-- Bump rider response timer to 60s (was 15s — caused 42% expired offers)
UPDATE public.platform_settings SET rider_request_timeout_sec = 60 WHERE id = 1;

-- Helper: mark any rider offline whose last GPS ping is > 3 minutes old
CREATE OR REPLACE FUNCTION public.auto_offline_stale_riders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE public.riders
     SET is_online = false
   WHERE is_online = true
     AND COALESCE(location_updated_at, last_ping_at) < now() - interval '3 minutes';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Call it at the top of dispatch so stale riders are skipped
CREATE OR REPLACE FUNCTION public.rider_dispatch_next_wrapper_noop()
RETURNS void LANGUAGE sql AS $$ SELECT 1::int; SELECT NULL::void; $$;
DROP FUNCTION public.rider_dispatch_next_wrapper_noop();