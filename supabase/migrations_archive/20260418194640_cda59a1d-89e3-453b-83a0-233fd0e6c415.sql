
-- POS sales (counter / cash register)
CREATE TABLE public.pos_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  recorded_by_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
  recorded_by_user_id UUID,
  client_uuid TEXT UNIQUE, -- for offline dedup
  subtotal NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  tip_amount NUMERIC NOT NULL DEFAULT 0,
  tip_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL,
  total NUMERIC NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  customer_name TEXT,
  customer_phone TEXT,
  note TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.pos_sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.pos_sales(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pos_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sale_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage pos sales" ON public.pos_sales
  FOR ALL USING (owns_restaurant(restaurant_id)) WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Staff view own pos sales" ON public.pos_sales
  FOR SELECT USING (EXISTS (SELECT 1 FROM staff_members sm WHERE sm.id = pos_sales.recorded_by_staff_id AND sm.user_id = auth.uid()));
CREATE POLICY "Staff insert pos sales" ON public.pos_sales
  FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM staff_members sm WHERE sm.restaurant_id = pos_sales.restaurant_id AND sm.user_id = auth.uid()));

CREATE POLICY "Owner manage pos sale items" ON public.pos_sale_items
  FOR ALL USING (EXISTS (SELECT 1 FROM pos_sales ps WHERE ps.id = pos_sale_items.sale_id AND owns_restaurant(ps.restaurant_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM pos_sales ps WHERE ps.id = pos_sale_items.sale_id AND owns_restaurant(ps.restaurant_id)));
CREATE POLICY "Staff insert pos sale items" ON public.pos_sale_items
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1 FROM pos_sales ps JOIN staff_members sm ON sm.restaurant_id = ps.restaurant_id
    WHERE ps.id = pos_sale_items.sale_id AND sm.user_id = auth.uid()
  ));

CREATE INDEX idx_pos_sales_restaurant ON public.pos_sales(restaurant_id, created_at DESC);
CREATE INDEX idx_pos_sale_items_sale ON public.pos_sale_items(sale_id);

-- Staff tip wallet
CREATE TABLE public.staff_tips (
  staff_id UUID PRIMARY KEY REFERENCES public.staff_members(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  total_earned NUMERIC NOT NULL DEFAULT 0,
  total_paid_out NUMERIC NOT NULL DEFAULT 0,
  balance NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.tip_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  type TEXT NOT NULL DEFAULT 'tip', -- 'tip' | 'payout'
  source TEXT, -- 'order' | 'pos' | 'manual'
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  pos_sale_id UUID REFERENCES public.pos_sales(id) ON DELETE SET NULL,
  note TEXT,
  recorded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_tips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tip_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage staff tips" ON public.staff_tips
  FOR ALL USING (owns_restaurant(restaurant_id)) WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Staff view own tips" ON public.staff_tips
  FOR SELECT USING (EXISTS (SELECT 1 FROM staff_members sm WHERE sm.id = staff_tips.staff_id AND sm.user_id = auth.uid()));

CREATE POLICY "Owner view tip transactions" ON public.tip_transactions
  FOR SELECT USING (owns_restaurant(restaurant_id));
CREATE POLICY "Staff view own tip transactions" ON public.tip_transactions
  FOR SELECT USING (EXISTS (SELECT 1 FROM staff_members sm WHERE sm.id = tip_transactions.staff_id AND sm.user_id = auth.uid()));
CREATE POLICY "Block direct tip writes" ON public.tip_transactions
  FOR INSERT WITH CHECK (false);
CREATE POLICY "Owner update tip transactions" ON public.tip_transactions
  FOR UPDATE USING (owns_restaurant(restaurant_id));

-- Add tip columns to orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tip_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tip_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL;

-- Function: credit a tip to a staff member's wallet (used by orders and POS)
CREATE OR REPLACE FUNCTION public.credit_staff_tip(
  _restaurant_id UUID,
  _staff_id UUID,
  _amount NUMERIC,
  _source TEXT,
  _order_id UUID DEFAULT NULL,
  _pos_sale_id UUID DEFAULT NULL,
  _note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_id UUID;
BEGIN
  IF _amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Amount must be positive');
  END IF;

  -- Ensure wallet exists
  INSERT INTO public.staff_tips (staff_id, restaurant_id, balance, total_earned)
  VALUES (_staff_id, _restaurant_id, 0, 0)
  ON CONFLICT (staff_id) DO NOTHING;

  -- Update wallet
  UPDATE public.staff_tips
  SET balance = balance + _amount,
      total_earned = total_earned + _amount,
      updated_at = now()
  WHERE staff_id = _staff_id;

  -- Insert tx (bypassing RLS via SECURITY DEFINER)
  INSERT INTO public.tip_transactions (restaurant_id, staff_id, amount, type, source, order_id, pos_sale_id, note, recorded_by)
  VALUES (_restaurant_id, _staff_id, _amount, 'tip', _source, _order_id, _pos_sale_id, _note, auth.uid())
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object('success', true, 'tx_id', v_tx_id);
END;
$$;

-- Function: payout (owner pays staff in cash, deducts from wallet)
CREATE OR REPLACE FUNCTION public.payout_staff_tip(
  _staff_id UUID,
  _amount NUMERIC,
  _note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id UUID;
  v_balance NUMERIC;
BEGIN
  SELECT restaurant_id, balance INTO v_restaurant_id, v_balance
  FROM public.staff_tips WHERE staff_id = _staff_id;

  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  IF NOT owns_restaurant(v_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;
  IF _amount <= 0 OR _amount > v_balance THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  UPDATE public.staff_tips
  SET balance = balance - _amount,
      total_paid_out = total_paid_out + _amount,
      updated_at = now()
  WHERE staff_id = _staff_id;

  INSERT INTO public.tip_transactions (restaurant_id, staff_id, amount, type, source, note, recorded_by)
  VALUES (v_restaurant_id, _staff_id, _amount, 'payout', 'manual', _note, auth.uid());

  RETURN jsonb_build_object('success', true, 'new_balance', v_balance - _amount);
END;
$$;

-- Trigger: when an order has tip_amount > 0 and tip_staff_id, auto-credit on insert
CREATE OR REPLACE FUNCTION public.handle_order_tip()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.tip_amount > 0 AND NEW.tip_staff_id IS NOT NULL THEN
    PERFORM public.credit_staff_tip(NEW.restaurant_id, NEW.tip_staff_id, NEW.tip_amount, 'order', NEW.id, NULL, 'Customer tip');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_tip_credit
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.handle_order_tip();

-- Trigger: same for POS sales
CREATE OR REPLACE FUNCTION public.handle_pos_sale_tip()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.tip_amount > 0 AND NEW.tip_staff_id IS NOT NULL THEN
    PERFORM public.credit_staff_tip(NEW.restaurant_id, NEW.tip_staff_id, NEW.tip_amount, 'pos', NULL, NEW.id, 'POS tip');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_pos_sale_tip_credit
AFTER INSERT ON public.pos_sales
FOR EACH ROW EXECUTE FUNCTION public.handle_pos_sale_tip();
