
CREATE TABLE public.entry_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  wallet_balance NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.entry_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Entry user sees own profile" ON public.entry_users
  FOR SELECT USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Entry user updates own basic info" ON public.entry_users
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin manages entry users" ON public.entry_users
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE TYPE entry_txn_type AS ENUM ('recharge','deduction','refund','adjustment');
CREATE TYPE entry_txn_status AS ENUM ('pending','approved','rejected');

CREATE TABLE public.entry_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_user_id UUID NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL,
  type entry_txn_type NOT NULL,
  status entry_txn_status NOT NULL DEFAULT 'approved',
  payment_method TEXT,
  trx_id TEXT,
  note TEXT,
  related_order_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.entry_wallet_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Entry user sees own txns" ON public.entry_wallet_transactions
  FOR SELECT USING (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
    OR has_role(auth.uid(), 'admin'::app_role)
  );
CREATE POLICY "Entry user creates recharge request" ON public.entry_wallet_transactions
  FOR INSERT WITH CHECK (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
    AND type = 'recharge' AND status = 'pending'
  );
CREATE POLICY "Admin manages txns" ON public.entry_wallet_transactions
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_entry_txn_user ON public.entry_wallet_transactions(entry_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.apply_entry_recharge_approval()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type = 'recharge' AND NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    UPDATE public.entry_users
      SET wallet_balance = wallet_balance + NEW.amount, updated_at = now()
      WHERE id = NEW.entry_user_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_entry_recharge_approve
  AFTER UPDATE ON public.entry_wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.apply_entry_recharge_approval();

CREATE TRIGGER trg_entry_users_updated BEFORE UPDATE ON public.entry_users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_entry_txn_updated BEFORE UPDATE ON public.entry_wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_entry_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (NEW.raw_user_meta_data->>'is_entry_user') = 'true' THEN
    INSERT INTO public.entry_users (user_id, name, phone)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
      NEW.raw_user_meta_data->>'phone'
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created_entry
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_entry_user();

CREATE TYPE online_order_source AS ENUM ('public','entry');
ALTER TABLE public.online_orders
  ADD COLUMN source online_order_source NOT NULL DEFAULT 'public',
  ADD COLUMN entry_user_id UUID REFERENCES public.entry_users(id) ON DELETE SET NULL,
  ADD COLUMN delivery_charge NUMERIC(10,2) NOT NULL DEFAULT 0;

CREATE POLICY "Entry user creates own orders" ON public.online_orders
  FOR INSERT WITH CHECK (
    source = 'entry'
    AND entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  );
CREATE POLICY "Entry user sees own orders" ON public.online_orders
  FOR SELECT USING (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.deduct_entry_wallet_on_order()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_balance NUMERIC;
BEGIN
  IF NEW.source = 'entry' AND NEW.entry_user_id IS NOT NULL AND NEW.delivery_charge > 0 THEN
    SELECT wallet_balance INTO v_balance FROM public.entry_users WHERE id = NEW.entry_user_id FOR UPDATE;
    IF v_balance IS NULL OR v_balance < NEW.delivery_charge THEN
      RAISE EXCEPTION 'Insufficient wallet balance';
    END IF;
    UPDATE public.entry_users SET wallet_balance = wallet_balance - NEW.delivery_charge, updated_at = now()
      WHERE id = NEW.entry_user_id;
    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (NEW.entry_user_id, NEW.delivery_charge, 'deduction', 'approved',
      'Order ' || NEW.order_code, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_entry_order_deduct
  AFTER INSERT ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.deduct_entry_wallet_on_order();

CREATE OR REPLACE FUNCTION public.refund_entry_wallet_on_cancel()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.source = 'entry' AND NEW.entry_user_id IS NOT NULL
     AND NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled'
     AND NEW.delivery_charge > 0 THEN
    UPDATE public.entry_users SET wallet_balance = wallet_balance + NEW.delivery_charge, updated_at = now()
      WHERE id = NEW.entry_user_id;
    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (NEW.entry_user_id, NEW.delivery_charge, 'refund', 'approved',
      'Refund cancelled order ' || NEW.order_code, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_entry_order_refund
  AFTER UPDATE ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.refund_entry_wallet_on_cancel();
