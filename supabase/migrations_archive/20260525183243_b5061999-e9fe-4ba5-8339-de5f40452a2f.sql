
-- 1) Restaurants: hide sensitive columns from anonymous (public) reads.
--    Keep authenticated grants intact so owner/staff/admin queries (gated by RLS) still work.
REVOKE SELECT (
  fb_capi_access_token,
  alert_email,
  alert_whatsapp,
  suspension_reason,
  suspended_by,
  suspended_at,
  approved_by
) ON public.restaurants FROM anon;

GRANT SELECT ON public.restaurants TO service_role;

-- 2) Customer check-ins: replace blanket public read with device-scoped read.
DROP POLICY IF EXISTS "Public read checkins" ON public.customer_checkins;

CREATE POLICY "Device-scoped read checkins"
ON public.customer_checkins
FOR SELECT
TO anon, authenticated
USING (
  device_id = NULLIF(current_setting('request.headers', true)::json->>'x-device-id', '')
);
