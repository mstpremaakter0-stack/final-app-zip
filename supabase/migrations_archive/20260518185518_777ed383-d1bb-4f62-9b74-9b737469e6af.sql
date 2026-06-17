-- SOS alerts table
CREATE TABLE public.rider_sos_alerts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rider_id UUID NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.online_orders(id) ON DELETE SET NULL,
  lat NUMERIC(10,6),
  lng NUMERIC(10,6),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  admin_note TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sos_status ON public.rider_sos_alerts(status, created_at DESC);
CREATE INDEX idx_sos_rider ON public.rider_sos_alerts(rider_id, created_at DESC);

ALTER TABLE public.rider_sos_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rider can insert own sos"
ON public.rider_sos_alerts FOR INSERT
WITH CHECK (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid()));

CREATE POLICY "rider can view own sos"
ON public.rider_sos_alerts FOR SELECT
USING (rider_id IN (SELECT id FROM public.riders WHERE user_id = auth.uid()));

CREATE POLICY "admins manage all sos"
ON public.rider_sos_alerts FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Add dark_mode preference to riders
ALTER TABLE public.riders ADD COLUMN IF NOT EXISTS dark_mode BOOLEAN NOT NULL DEFAULT false;