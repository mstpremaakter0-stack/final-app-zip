
ALTER TABLE public.refund_complaint_history
  ADD COLUMN IF NOT EXISTS proof_photo_url text,
  ADD COLUMN IF NOT EXISTS gps_verified boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS gps_distance_m numeric,
  ADD COLUMN IF NOT EXISTS verified_by_admin uuid;

CREATE TABLE IF NOT EXISTS public.capi_events_log (
  id bigserial PRIMARY KEY,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  event_id text NOT NULL,
  event_name text NOT NULL,
  pixel_id text,
  value_bdt numeric(12,2),
  customer_phone text,
  customer_email text,
  status text NOT NULL DEFAULT 'pending',
  http_status int,
  fb_trace_id text,
  error text,
  request_payload jsonb,
  response_payload jsonb,
  fired_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_capi_events_restaurant ON public.capi_events_log(restaurant_id, fired_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_capi_events_event_id ON public.capi_events_log(event_id);

ALTER TABLE public.capi_events_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super admin manage capi events" ON public.capi_events_log;
CREATE POLICY "super admin manage capi events" ON public.capi_events_log
  TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role));

DROP POLICY IF EXISTS "owner read own capi events" ON public.capi_events_log;
CREATE POLICY "owner read own capi events" ON public.capi_events_log
  FOR SELECT TO authenticated
  USING (restaurant_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.restaurants r WHERE r.id = capi_events_log.restaurant_id AND r.owner_id = auth.uid()
  ));

-- storage bucket for refund proof photos (reuse review-photos public bucket; nothing to create)

-- helper RPC for owner to read recent pixel events for their restaurant
CREATE OR REPLACE FUNCTION public.get_owner_pixel_events(_restaurant_id uuid, _limit int DEFAULT 50)
RETURNS TABLE(id bigint, event_name text, value_bdt numeric, fired_at timestamptz, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, event_name, value_bdt, fired_at, status
  FROM public.pixel_events_log
  WHERE restaurant_id = _restaurant_id
    AND EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = _restaurant_id AND r.owner_id = auth.uid())
  ORDER BY fired_at DESC
  LIMIT LEAST(GREATEST(_limit, 1), 500);
$$;
GRANT EXECUTE ON FUNCTION public.get_owner_pixel_events(uuid, int) TO authenticated;
