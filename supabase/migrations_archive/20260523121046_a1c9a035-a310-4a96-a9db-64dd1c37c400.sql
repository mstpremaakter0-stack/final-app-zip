
-- Owner payout accounts
CREATE TABLE IF NOT EXISTS public.owner_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  method text NOT NULL CHECK (method IN ('bkash','nagad','upay','bank')),
  account_name text NOT NULL,
  account_number text NOT NULL,
  branch text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_owner_payout_owner ON public.owner_payout_accounts(owner_id);
ALTER TABLE public.owner_payout_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_manage_own_payout" ON public.owner_payout_accounts;
CREATE POLICY "owner_manage_own_payout" ON public.owner_payout_accounts
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "admin_read_owner_payout" ON public.owner_payout_accounts;
CREATE POLICY "admin_read_owner_payout" ON public.owner_payout_accounts
  FOR SELECT USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin'));

CREATE TRIGGER owner_payout_set_updated
  BEFORE UPDATE ON public.owner_payout_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Owner settlement requests
CREATE TABLE IF NOT EXISTS public.owner_settlement_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('bkash','nagad','upay','bank')),
  payout_account_id uuid REFERENCES public.owner_payout_accounts(id) ON DELETE SET NULL,
  account_info text,
  proof_image_url text,
  accepted_terms boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','completed')),
  owner_note text,
  admin_note text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_owner_settle_owner ON public.owner_settlement_requests(owner_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_owner_settle_status ON public.owner_settlement_requests(status, requested_at DESC);

ALTER TABLE public.owner_settlement_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_insert_own_settle" ON public.owner_settlement_requests;
CREATE POLICY "owner_insert_own_settle" ON public.owner_settlement_requests
  FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "owner_view_own_settle" ON public.owner_settlement_requests;
CREATE POLICY "owner_view_own_settle" ON public.owner_settlement_requests
  FOR SELECT USING (owner_id = auth.uid() OR has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin'));

DROP POLICY IF EXISTS "admin_update_owner_settle" ON public.owner_settlement_requests;
CREATE POLICY "admin_update_owner_settle" ON public.owner_settlement_requests
  FOR UPDATE USING (has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin'));

CREATE TRIGGER owner_settle_set_updated
  BEFORE UPDATE ON public.owner_settlement_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Balance function: company owes owner = settled COD amount - locked/paid settlements
CREATE OR REPLACE FUNCTION public.get_owner_cod_balance(_owner_id uuid)
RETURNS TABLE(
  total_cod_collected numeric,
  pending_settlement numeric,
  paid_settlement numeric,
  available numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH cod AS (
    SELECT COALESCE(SUM(o.total),0)::numeric AS amt
    FROM public.online_orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    JOIN public.rider_cod_ledger l ON l.online_order_id = o.id
    WHERE r.owner_id = _owner_id
      AND o.payment_method = 'cod'
      AND o.status = 'delivered'
      AND l.settled_at IS NOT NULL
  ),
  pend AS (
    SELECT COALESCE(SUM(amount),0)::numeric AS amt
    FROM public.owner_settlement_requests
    WHERE owner_id = _owner_id AND status IN ('pending','approved')
  ),
  paid AS (
    SELECT COALESCE(SUM(amount),0)::numeric AS amt
    FROM public.owner_settlement_requests
    WHERE owner_id = _owner_id AND status = 'completed'
  )
  SELECT cod.amt,
         pend.amt,
         paid.amt,
         GREATEST(cod.amt - pend.amt - paid.amt, 0)
  FROM cod, pend, paid;
$$;

REVOKE EXECUTE ON FUNCTION public.get_owner_cod_balance(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_owner_cod_balance(uuid) TO authenticated;
