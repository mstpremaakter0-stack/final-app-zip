
-- 1. Add platform_fee to orders
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS platform_fee numeric NOT NULL DEFAULT 0;

-- 2. restaurant_credits
CREATE TABLE IF NOT EXISTS public.restaurant_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  balance numeric NOT NULL DEFAULT 0,
  negative_limit numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.restaurant_credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own credits" ON public.restaurant_credits
  FOR SELECT USING (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view all credits" ON public.restaurant_credits
  FOR SELECT USING (is_super_admin());
CREATE POLICY "Super admin update credits" ON public.restaurant_credits
  FOR UPDATE USING (is_super_admin());
CREATE POLICY "Super admin insert credits" ON public.restaurant_credits
  FOR INSERT WITH CHECK (is_super_admin());

-- 3. credit_transactions
CREATE TABLE IF NOT EXISTS public.credit_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  amount numeric NOT NULL,
  type text NOT NULL CHECK (type IN ('load','fee','adjustment')),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected')),
  bkash_number text,
  bkash_trx_id text,
  admin_note text,
  admin_user_id uuid,
  order_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
ALTER TABLE public.credit_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own transactions" ON public.credit_transactions
  FOR SELECT USING (owns_restaurant(restaurant_id));
CREATE POLICY "Owner create load request" ON public.credit_transactions
  FOR INSERT WITH CHECK (
    owns_restaurant(restaurant_id) AND type = 'load' AND status = 'pending'
  );
CREATE POLICY "Super admin view all transactions" ON public.credit_transactions
  FOR SELECT USING (is_super_admin());
CREATE POLICY "Super admin insert transactions" ON public.credit_transactions
  FOR INSERT WITH CHECK (is_super_admin());
CREATE POLICY "Super admin update transactions" ON public.credit_transactions
  FOR UPDATE USING (is_super_admin());

-- 4. platform_settings (singleton)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  bkash_number text,
  fee_percent numeric NOT NULL DEFAULT 3,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.platform_settings (id, bkash_number) VALUES (1, '01XXXXXXXXX') ON CONFLICT DO NOTHING;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view settings" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Super admin update settings" ON public.platform_settings FOR UPDATE USING (is_super_admin());

-- 5. platform_ads
CREATE TABLE IF NOT EXISTS public.platform_ads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  image_url text NOT NULL,
  link_url text,
  position int NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_ads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view active ads" ON public.platform_ads FOR SELECT USING (is_active = true);
CREATE POLICY "Super admin view all ads" ON public.platform_ads FOR SELECT USING (is_super_admin());
CREATE POLICY "Super admin manage ads insert" ON public.platform_ads FOR INSERT WITH CHECK (is_super_admin());
CREATE POLICY "Super admin manage ads update" ON public.platform_ads FOR UPDATE USING (is_super_admin());
CREATE POLICY "Super admin manage ads delete" ON public.platform_ads FOR DELETE USING (is_super_admin());

-- 6. Auto-create credit row for new restaurants
CREATE OR REPLACE FUNCTION public.create_restaurant_credit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_create_restaurant_credit ON public.restaurants;
CREATE TRIGGER trg_create_restaurant_credit AFTER INSERT ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.create_restaurant_credit();

-- Backfill existing restaurants
INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
SELECT id, 0, 0 FROM public.restaurants
ON CONFLICT (restaurant_id) DO NOTHING;

-- 7. Order insert trigger: calculate fee, check credit, deduct
CREATE OR REPLACE FUNCTION public.process_order_fee()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fee numeric;
  v_pct numeric;
  v_balance numeric;
  v_neg_limit numeric;
BEGIN
  SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
  IF v_pct IS NULL THEN v_pct := 3; END IF;

  v_fee := ROUND((NEW.total * v_pct / 100)::numeric, 2);
  NEW.platform_fee := v_fee;

  -- Ensure credit row exists
  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  IF (v_balance - v_fee) < (-1 * v_neg_limit) THEN
    RAISE EXCEPTION 'RESTAURANT_CREDIT_EXHAUSTED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.restaurant_credits
    SET balance = balance - v_fee, updated_at = now()
    WHERE restaurant_id = NEW.restaurant_id;

  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_process_order_fee ON public.orders;
CREATE TRIGGER trg_process_order_fee BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.process_order_fee();

-- Log fee deduction after order insert
CREATE OR REPLACE FUNCTION public.log_order_fee_tx()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.credit_transactions (restaurant_id, amount, type, status, order_id, approved_at)
  VALUES (NEW.restaurant_id, -1 * NEW.platform_fee, 'fee', 'approved', NEW.id, now());
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_log_order_fee ON public.orders;
CREATE TRIGGER trg_log_order_fee AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.log_order_fee_tx();

-- 8. Approve credit load function (admin only)
CREATE OR REPLACE FUNCTION public.approve_credit_load(_tx_id uuid, _approve boolean, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tx public.credit_transactions;
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  SELECT * INTO v_tx FROM public.credit_transactions WHERE id = _tx_id;
  IF v_tx IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Not found'); END IF;
  IF v_tx.status <> 'pending' THEN RETURN jsonb_build_object('success', false, 'error', 'Already processed'); END IF;

  IF _approve THEN
    UPDATE public.restaurant_credits
      SET balance = balance + v_tx.amount, updated_at = now()
      WHERE restaurant_id = v_tx.restaurant_id;
    UPDATE public.credit_transactions
      SET status = 'approved', admin_user_id = auth.uid(), admin_note = _note, approved_at = now()
      WHERE id = _tx_id;
  ELSE
    UPDATE public.credit_transactions
      SET status = 'rejected', admin_user_id = auth.uid(), admin_note = _note, approved_at = now()
      WHERE id = _tx_id;
  END IF;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), CASE WHEN _approve THEN 'approve_credit' ELSE 'reject_credit' END, 'credit_transaction', _tx_id,
            jsonb_build_object('amount', v_tx.amount, 'restaurant_id', v_tx.restaurant_id));

  RETURN jsonb_build_object('success', true);
END;
$$;
