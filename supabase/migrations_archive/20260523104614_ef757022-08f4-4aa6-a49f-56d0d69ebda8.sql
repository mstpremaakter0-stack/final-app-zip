
-- 1) platform_payout_accounts
CREATE TABLE public.platform_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  method text NOT NULL CHECK (method IN ('bkash','nagad','upay','bank')),
  account_name text NOT NULL,
  account_number text NOT NULL,
  branch text,
  instructions text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_payout_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone_auth_view_active_payout_accounts" ON public.platform_payout_accounts
  FOR SELECT TO authenticated USING (is_active = true OR has_role(auth.uid(),'super_admin') OR has_role(auth.uid(),'admin'));
CREATE POLICY "super_admin_manage_platform_payout_accounts" ON public.platform_payout_accounts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'))
  WITH CHECK (has_role(auth.uid(),'super_admin'));
CREATE TRIGGER trg_platform_payout_accounts_updated
  BEFORE UPDATE ON public.platform_payout_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) rider_payout_accounts
CREATE TABLE public.rider_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('bkash','nagad','upay','bank')),
  account_name text NOT NULL,
  account_number text NOT NULL,
  branch text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_rider_payout_accounts_rider ON public.rider_payout_accounts(rider_id);
ALTER TABLE public.rider_payout_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rider_manage_own_payout_accounts" ON public.rider_payout_accounts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_payout_accounts.rider_id AND r.user_id = auth.uid())
         OR has_role(auth.uid(),'admin') OR has_role(auth.uid(),'super_admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_payout_accounts.rider_id AND r.user_id = auth.uid()));
CREATE TRIGGER trg_rider_payout_accounts_updated
  BEFORE UPDATE ON public.rider_payout_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Extend rider_settlement_requests
ALTER TABLE public.rider_settlement_requests
  ADD COLUMN IF NOT EXISTS accepted_terms boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payout_account_id uuid REFERENCES public.rider_payout_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS proof_image_url text;

-- 4) Extend payment_verifications
ALTER TABLE public.payment_verifications
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'entry_order'
    CHECK (source IN ('entry_order','rider_cod_settlement','owner_credit_topup','other')),
  ADD COLUMN IF NOT EXISTS payout_account_id uuid REFERENCES public.platform_payout_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS proof_image_url text,
  ADD COLUMN IF NOT EXISTS payer_name text,
  ADD COLUMN IF NOT EXISTS payer_phone text,
  ADD COLUMN IF NOT EXISTS owner_restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rider_id uuid REFERENCES public.riders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submitted_by uuid;

CREATE INDEX IF NOT EXISTS idx_pay_verif_source ON public.payment_verifications(source, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pay_verif_owner_rest ON public.payment_verifications(owner_restaurant_id);
CREATE INDEX IF NOT EXISTS idx_pay_verif_rider ON public.payment_verifications(rider_id);

-- Additional SELECT policies for owners & riders viewing their own proofs
CREATE POLICY "owner_view_own_restaurant_proofs" ON public.payment_verifications
  FOR SELECT TO authenticated
  USING (owner_restaurant_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.restaurants r WHERE r.id = payment_verifications.owner_restaurant_id AND r.owner_id = auth.uid()
  ));

CREATE POLICY "rider_view_own_proofs" ON public.payment_verifications
  FOR SELECT TO authenticated
  USING (rider_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.riders rr WHERE rr.id = payment_verifications.rider_id AND rr.user_id = auth.uid()
  ));

-- Allow authenticated users to INSERT their own proof submissions (must match self)
CREATE POLICY "auth_users_insert_own_proofs" ON public.payment_verifications
  FOR INSERT TO authenticated
  