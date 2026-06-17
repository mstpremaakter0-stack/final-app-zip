
-- 1. extend riders
ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS vehicle_no text,
  ADD COLUMN IF NOT EXISTS last_ping_at timestamptz,
  ADD COLUMN IF NOT EXISTS max_concurrent int NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS commission_per_order numeric(10,2) NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS total_cod_collected numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_deliveries int NOT NULL DEFAULT 0;

-- 2. rider_order_requests
CREATE TABLE IF NOT EXISTS public.rider_order_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  online_order_id uuid NOT NULL REFERENCES public.online_orders(id) ON DELETE CASCADE,
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  distance_km numeric(6,2),
  priority int NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 seconds')
);
CREATE INDEX IF NOT EXISTS idx_ror_rider_status ON public.rider_order_requests(rider_id, status);
CREATE INDEX IF NOT EXISTS idx_ror_order ON public.rider_order_requests(online_order_id);

ALTER TABLE public.rider_order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ror_rider_select" ON public.rider_order_requests;
CREATE POLICY "ror_rider_select" ON public.rider_order_requests FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin')
  );
DROP POLICY IF EXISTS "ror_rider_update" ON public.rider_order_requests;
CREATE POLICY "ror_rider_update" ON public.rider_order_requests FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin')
  );

-- 3. rider_cod_ledger
CREATE TABLE IF NOT EXISTS public.rider_cod_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  online_order_id uuid NOT NULL REFERENCES public.online_orders(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL,
  earning numeric(10,2) NOT NULL DEFAULT 0,
  collected_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  notes text
);
CREATE INDEX IF NOT EXISTS idx_cod_rider ON public.rider_cod_ledger(rider_id, collected_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_cod_order ON public.rider_cod_ledger(online_order_id);

ALTER TABLE public.rider_cod_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cod_rider_select" ON public.rider_cod_ledger;
CREATE POLICY "cod_rider_select" ON public.rider_cod_ledger FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin')
  );
DROP POLICY IF EXISTS "cod_rider_insert" ON public.rider_cod_ledger;
CREATE POLICY "cod_rider_insert" ON public.rider_cod_ledger FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin')
  );
DROP POLICY IF EXISTS "cod_admin_update" ON public.rider_cod_ledger;
CREATE POLICY "cod_admin_update" ON public.rider_cod_ledger FOR UPDATE
  USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

-- 4. platform_settings additions
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS rider_smart_radius_m int NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS rider_request_timeout_sec int NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS rider_max_concurrent int NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS rider_commission_per_order numeric(10,2) NOT NULL DEFAULT 30;

-- 5. realtime (riders already in publication)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rider_order_requests;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
