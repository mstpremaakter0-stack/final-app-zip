
-- Tier enum
DO $$ BEGIN
  CREATE TYPE entry_tier AS ENUM ('bronze','silver','gold');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Extend entry_users
ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS lifetime_points integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS available_points integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS monthly_order_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_tier entry_tier NOT NULL DEFAULT 'bronze',
  ADD COLUMN IF NOT EXISTS referred_by_code text;

-- Loyalty ledger
CREATE TABLE IF NOT EXISTS public.entry_loyalty_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  delta integer NOT NULL,
  kind text NOT NULL,           -- 'earn' | 'redeem' | 'adjust' | 'referral'
  related_order_id uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_entry_loyalty_user ON public.entry_loyalty_ledger(entry_user_id, created_at DESC);
ALTER TABLE public.entry_loyalty_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User reads own loyalty" ON public.entry_loyalty_ledger FOR SELECT TO authenticated
  USING (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
    OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "Admin manages loyalty" ON public.entry_loyalty_ledger FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

-- Referrals
CREATE TABLE IF NOT EXISTS public.entry_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  referee_entry_user_id uuid REFERENCES public.entry_users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending', -- pending | converted
  reward_paid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  converted_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_entry_ref_referrer ON public.entry_referrals(referrer_entry_user_id);
ALTER TABLE public.entry_referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads referral by code" ON public.entry_referrals FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin manages referrals" ON public.entry_referrals FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "User creates own referral" ON public.entry_referrals FOR INSERT TO authenticated
  WITH CHECK (referrer_entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()));

-- Promo codes
CREATE TABLE IF NOT EXISTS public.entry_promo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  discount_type text NOT NULL DEFAULT 'percent', -- 'percent' | 'flat'
  discount_value numeric(10,2) NOT NULL,
  max_uses integer,
  used_count integer NOT NULL DEFAULT 0,
  per_user_limit integer NOT NULL DEFAULT 1,
  min_order_total numeric(10,2),
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.entry_promo_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads active promo" ON public.entry_promo_codes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manages promo" ON public.entry_promo_codes FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

CREATE TABLE IF NOT EXISTS public.entry_promo_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_code_id uuid NOT NULL REFERENCES public.entry_promo_codes(id) ON DELETE CASCADE,
  entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  order_id uuid,
  discount_applied numeric(10,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_promo_redeem_user ON public.entry_promo_redemptions(entry_user_id, promo_code_id);
ALTER TABLE public.entry_promo_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "User reads own redemptions" ON public.entry_promo_redemptions FOR SELECT TO authenticated
  USING (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
    OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "User inserts own redemption" ON public.entry_promo_redemptions FOR INSERT TO authenticated
  WITH CHECK (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()));

-- Tier settings (singleton row)
CREATE TABLE IF NOT EXISTS public.entry_tier_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  silver_min_orders integer NOT NULL DEFAULT 20,
  gold_min_orders integer NOT NULL DEFAULT 50,
  silver_fee_discount_pct numeric(5,2) NOT NULL DEFAULT 10,
  gold_fee_discount_pct numeric(5,2) NOT NULL DEFAULT 25,
  points_per_taka numeric(5,2) NOT NULL DEFAULT 1,
  points_redeem_rate numeric(5,2) NOT NULL DEFAULT 1, -- 1 point = 1 taka wallet credit
  referrer_bonus_points integer NOT NULL DEFAULT 100,
  referee_bonus_points integer NOT NULL DEFAULT 50,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.entry_tier_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.entry_tier_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads tier settings" ON public.entry_tier_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manages tier settings" ON public.entry_tier_settings FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

-- Merchant onboarding applications (separate from entry_users to allow approval flow before account is granted access)
CREATE TABLE IF NOT EXISTS public.entry_onboarding_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id uuid,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text,
  business_name text,
  business_address text,
  nid_number text,
  nid_document_url text,
  business_document_url text,
  note text,
  status text NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.entry_onboarding_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can apply" ON public.entry_onboarding_applications FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Applicant reads own" ON public.entry_onboarding_applications FOR SELECT TO authenticated
  USING (applicant_user_id = auth.uid()
    OR has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));
CREATE POLICY "Admin manages applications" ON public.entry_onboarding_applications FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'admin'::app_role) OR has_role(auth.uid(),'super_admin'::app_role));

-- Function: recalc tier for an entry user
CREATE OR REPLACE FUNCTION public.recalc_entry_tier(_entry_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_silver int; v_gold int; v_count int; v_tier entry_tier;
BEGIN
  SELECT silver_min_orders, gold_min_orders INTO v_silver, v_gold FROM entry_tier_settings WHERE id = 1;
  SELECT COUNT(*) INTO v_count FROM online_orders
    WHERE entry_user_id = _entry_user_id
      AND status = 'delivered'
      AND created_at >= date_trunc('month', now());
  v_tier := CASE
    WHEN v_count >= v_gold THEN 'gold'::entry_tier
    WHEN v_count >= v_silver THEN 'silver'::entry_tier
    ELSE 'bronze'::entry_tier END;
  UPDATE entry_users SET monthly_order_count = v_count, current_tier = v_tier, updated_at = now()
    WHERE id = _entry_user_id;
END;
$$;

-- Function: award loyalty points on delivered
CREATE OR REPLACE FUNCTION public.award_entry_loyalty_on_delivered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_pts int; v_rate numeric;
BEGIN
  IF NEW.entry_user_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'delivered' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'delivered') THEN
    SELECT points_per_taka INTO v_rate FROM entry_tier_settings WHERE id = 1;
    v_pts := FLOOR(COALESCE(NEW.total,0) * COALESCE(v_rate,1));
    IF v_pts > 0 THEN
      INSERT INTO entry_loyalty_ledger(entry_user_id, delta, kind, related_order_id, note)
        VALUES (NEW.entry_user_id, v_pts, 'earn', NEW.id, 'Order delivered');
      UPDATE entry_users
        SET lifetime_points = lifetime_points + v_pts,
            available_points = available_points + v_pts,
            updated_at = now()
        WHERE id = NEW.entry_user_id;
    END IF;
    PERFORM recalc_entry_tier(NEW.entry_user_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_award_entry_loyalty ON public.online_orders;
CREATE TRIGGER trg_award_entry_loyalty
  AFTER INSERT OR UPDATE OF status ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION award_entry_loyalty_on_delivered();

-- Function: redeem points → wallet
CREATE OR REPLACE FUNCTION public.redeem_entry_points(_points integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_id uuid; v_avail int; v_rate numeric; v_amount numeric;
BEGIN
  SELECT id, available_points INTO v_id, v_avail FROM entry_users WHERE user_id = auth.uid();
  IF v_id IS NULL THEN RAISE EXCEPTION 'Not an entry user'; END IF;
  IF _points <= 0 OR _points > v_avail THEN RAISE EXCEPTION 'Invalid points'; END IF;
  SELECT points_redeem_rate INTO v_rate FROM entry_tier_settings WHERE id = 1;
  v_amount := _points * COALESCE(v_rate, 1);
  UPDATE entry_users SET available_points = available_points - _points,
    wallet_balance = wallet_balance + v_amount, updated_at = now() WHERE id = v_id;
  INSERT INTO entry_loyalty_ledger(entry_user_id, delta, kind, note)
    VALUES (v_id, -_points, 'redeem', 'Redeemed to wallet ৳' || v_amount::text);
  INSERT INTO entry_wallet_transactions(entry_user_id, amount, type, status, note)
    VALUES (v_id, v_amount, 'recharge'::entry_txn_type, 'approved'::entry_txn_status, 'Loyalty points redeem');
  RETURN jsonb_build_object('ok', true, 'amount', v_amount);
END;
$$;

-- Function: apply promo code (returns discount calc; does not insert redemption — frontend does after order created)
CREATE OR REPLACE FUNCTION public.validate_entry_promo(_code text, _order_total numeric)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE p record; v_user uuid; v_used int;
BEGIN
  SELECT id INTO v_user FROM entry_users WHERE user_id = auth.uid();
  IF v_user IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'auth'); END IF;
  SELECT * INTO p FROM entry_promo_codes WHERE code = upper(_code) AND is_active = true
    AND (valid_until IS NULL OR valid_until > now()) AND valid_from <= now();
  IF p IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid'); END IF;
  IF p.max_uses IS NOT NULL AND p.used_count >= p.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'error', 'exhausted'); END IF;
  IF p.min_order_total IS NOT NULL AND _order_total < p.min_order_total THEN
    RETURN jsonb_build_object('ok', false, 'error', 'min_total', 'min', p.min_order_total); END IF;
  SELECT COUNT(*) INTO v_used FROM entry_promo_redemptions WHERE entry_user_id = v_user AND promo_code_id = p.id;
  IF v_used >= p.per_user_limit THEN
    RETURN jsonb_build_object('ok', false, 'error', 'per_user'); END IF;
  RETURN jsonb_build_object('ok', true, 'promo_id', p.id,
    'discount', CASE WHEN p.discount_type = 'percent'
      THEN ROUND(_order_total * p.discount_value / 100, 2)
      ELSE p.discount_value END,
    'discount_type', p.discount_type, 'discount_value', p.discount_value);
END;
$$;

-- Referral conversion: when referee places first delivered order
CREATE OR REPLACE FUNCTION public.convert_entry_referral_on_delivered()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_ref record; v_settings record; v_referrer uuid;
BEGIN
  IF NEW.entry_user_id IS NULL OR NEW.status <> 'delivered' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'delivered' THEN RETURN NEW; END IF;
  SELECT * INTO v_ref FROM entry_referrals
    WHERE referee_entry_user_id = NEW.entry_user_id AND status = 'pending' AND reward_paid = false LIMIT 1;
  IF v_ref IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_settings FROM entry_tier_settings WHERE id = 1;
  v_referrer := v_ref.referrer_entry_user_id;

  UPDATE entry_users SET available_points = available_points + v_settings.referrer_bonus_points,
                         lifetime_points = lifetime_points + v_settings.referrer_bonus_points
    WHERE id = v_referrer;
  INSERT INTO entry_loyalty_ledger(entry_user_id, delta, kind, note)
    VALUES (v_referrer, v_settings.referrer_bonus_points, 'referral', 'Referral converted');

  UPDATE entry_users SET available_points = available_points + v_settings.referee_bonus_points,
                         lifetime_points = lifetime_points + v_settings.referee_bonus_points
    WHERE id = NEW.entry_user_id;
  INSERT INTO entry_loyalty_ledger(entry_user_id, delta, kind, note)
    VALUES (NEW.entry_user_id, v_settings.referee_bonus_points, 'referral', 'Referral signup bonus');

  UPDATE entry_referrals SET status = 'converted', reward_paid = true, converted_at = now() WHERE id = v_ref.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_convert_entry_referral ON public.online_orders;
CREATE TRIGGER trg_convert_entry_referral
  AFTER INSERT OR UPDATE OF status ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION convert_entry_referral_on_delivered();
