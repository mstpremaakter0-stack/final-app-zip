-- 1. Settlement requests
CREATE TABLE IF NOT EXISTS public.rider_settlement_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id UUID NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','bkash','nagad','bank')),
  account_info TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','completed')),
  rider_note TEXT,
  admin_note TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_settle_rider ON public.rider_settlement_requests(rider_id, requested_at DESC);
ALTER TABLE public.rider_settlement_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rider_view_own_settle" ON public.rider_settlement_requests
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );
CREATE POLICY "rider_create_own_settle" ON public.rider_settlement_requests
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
  );
CREATE POLICY "admin_update_settle" ON public.rider_settlement_requests
  FOR UPDATE USING (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)
  );

-- 2. Issue reports
CREATE TABLE IF NOT EXISTS public.rider_issue_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id UUID NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  online_order_id UUID REFERENCES public.online_orders(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved','dismissed')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_issue_rider ON public.rider_issue_reports(rider_id, created_at DESC);
ALTER TABLE public.rider_issue_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rider_view_own_issue" ON public.rider_issue_reports
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );
CREATE POLICY "rider_create_own_issue" ON public.rider_issue_reports
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM riders r WHERE r.id = rider_id AND r.user_id = auth.uid())
  );
CREATE POLICY "admin_update_issue" ON public.rider_issue_reports
  FOR UPDATE USING (
    has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)
  );

-- 3. Document expiry on riders
ALTER TABLE public.riders
  ADD COLUMN IF NOT EXISTS license_expiry DATE,
  ADD COLUMN IF NOT EXISTS nid_expiry DATE;