
ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS trust_score numeric NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_entry_users_trust ON public.entry_users(trust_score, is_suspended);

CREATE TABLE IF NOT EXISTS public.payment_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.online_orders(id) ON DELETE CASCADE,
  entry_user_id uuid REFERENCES public.entry_users(id) ON DELETE SET NULL,
  payment_method text NOT NULL,
  trx_id text NOT NULL,
  amount numeric(10,2) NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  is_duplicate boolean NOT NULL DEFAULT false,
  reject_reason text,
  verified_by uuid,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pay_verif_status ON public.payment_verifications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pay_verif_trx ON public.payment_verifications(trx_id);
CREATE INDEX IF NOT EXISTS idx_pay_verif_entry_user ON public.payment_verifications(entry_user_id);

ALTER TABLE public.payment_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage payment_verifications" ON public.payment_verifications
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Entry user sees own verifications" ON public.payment_verifications
  FOR SELECT TO authenticated
  USING (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.customer_complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.online_orders(id) ON DELETE SET NULL,
  severity text NOT NULL DEFAULT 'low',
  reason text NOT NULL,
  resolved boolean NOT NULL DEFAULT false,
  logged_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_complaints_user ON public.customer_complaints(entry_user_id, created_at DESC);

ALTER TABLE public.customer_complaints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage complaints" ON public.customer_complaints
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Entry user sees own complaints" ON public.customer_complaints
  FOR SELECT TO authenticated
  USING (entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid()));

CREATE OR REPLACE FUNCTION public.flag_duplicate_trxid()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.payment_verifications
    WHERE trx_id = NEW.trx_id
      AND payment_method = NEW.payment_method
      AND id <> NEW.id
      AND status IN ('pending', 'approved')
  ) THEN
    NEW.is_duplicate := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_flag_duplicate_trxid ON public.payment_verifications;
CREATE TRIGGER trg_flag_duplicate_trxid
  BEFORE INSERT ON public.payment_verifications
  FOR EACH ROW EXECUTE FUNCTION public.flag_duplicate_trxid();

CREATE OR REPLACE FUNCTION public.recalc_entry_trust_score(p_entry_user_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  total_orders int;
  cancelled_orders int;
  cancel_rate numeric;
  fake_trx_count int;
  complaint_low int;
  complaint_med int;
  complaint_high int;
  refill_count int;
  score numeric;
BEGIN
  SELECT COUNT(*), COUNT(*) FILTER (WHERE status = 'cancelled')
    INTO total_orders, cancelled_orders
  FROM public.online_orders
  WHERE entry_user_id = p_entry_user_id
    AND created_at > now() - interval '30 days';

  cancel_rate := CASE WHEN total_orders > 0 THEN (cancelled_orders::numeric / total_orders) * 100 ELSE 0 END;

  SELECT COUNT(*) INTO fake_trx_count
  FROM public.payment_verifications
  WHERE entry_user_id = p_entry_user_id
    AND (status = 'rejected' OR is_duplicate = true)
    AND created_at > now() - interval '90 days';

  SELECT
    COUNT(*) FILTER (WHERE severity = 'low'),
    COUNT(*) FILTER (WHERE severity = 'medium'),
    COUNT(*) FILTER (WHERE severity = 'high')
    INTO complaint_low, complaint_med, complaint_high
  FROM public.customer_complaints
  WHERE entry_user_id = p_entry_user_id
    AND resolved = false;

  SELECT COUNT(*) INTO refill_count
  FROM public.entry_wallet_transactions
  WHERE entry_user_id = p_entry_user_id
    AND amount > 0
    AND created_at > now() - interval '30 days';

  score := 100
    - LEAST(40, cancel_rate * 0.5)
    - LEAST(30, fake_trx_count * 15)
    - LEAST(30, complaint_low * 3 + complaint_med * 8 + complaint_high * 15)
    + LEAST(10, refill_count * 2);

  score := GREATEST(0, LEAST(100, score));

  UPDATE public.entry_users
  SET trust_score = score,
      is_suspended = CASE WHEN score < 30 AND NOT is_suspended THEN true ELSE is_suspended END,
      suspension_reason = CASE WHEN score < 30 AND NOT is_suspended THEN 'Auto-suspended: trust score ' || ROUND(score, 1) ELSE suspension_reason END,
      suspended_at = CASE WHEN score < 30 AND NOT is_suspended THEN now() ELSE suspended_at END,
      updated_at = now()
  WHERE id = p_entry_user_id;

  RETURN score;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_recalc_trust_on_order()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.entry_user_id IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    PERFORM public.recalc_entry_trust_score(NEW.entry_user_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_trust_order ON public.online_orders;
CREATE TRIGGER trg_recalc_trust_order
  AFTER INSERT OR UPDATE OF status ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_trust_on_order();

CREATE OR REPLACE FUNCTION public.trg_recalc_trust_on_payment()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.entry_user_id IS NOT NULL THEN
    PERFORM public.recalc_entry_trust_score(NEW.entry_user_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_trust_payment ON public.payment_verifications;
CREATE TRIGGER trg_recalc_trust_payment
  AFTER INSERT OR UPDATE OF status, is_duplicate ON public.payment_verifications
  FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_trust_on_payment();

CREATE OR REPLACE FUNCTION public.trg_recalc_trust_on_complaint()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.recalc_entry_trust_score(COALESCE(NEW.entry_user_id, OLD.entry_user_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_trust_complaint ON public.customer_complaints;
CREATE TRIGGER trg_recalc_trust_complaint
  AFTER INSERT OR UPDATE OR DELETE ON public.customer_complaints
  FOR EACH ROW EXECUTE FUNCTION public.trg_recalc_trust_on_complaint();
