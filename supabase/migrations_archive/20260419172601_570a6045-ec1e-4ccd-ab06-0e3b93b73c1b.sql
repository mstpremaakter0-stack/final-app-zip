-- Auto-credit staff tip wallet when an order with tip is created
CREATE OR REPLACE FUNCTION public.handle_order_tip_credit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.tip_amount IS NULL OR NEW.tip_amount <= 0 OR NEW.tip_staff_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Insert tip transaction (idempotent: skip if already recorded for this order+staff)
  INSERT INTO public.tip_transactions (restaurant_id, staff_id, order_id, amount, type, source, note)
  SELECT NEW.restaurant_id, NEW.tip_staff_id, NEW.id, NEW.tip_amount, 'earned', 'order', NULL
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tip_transactions
    WHERE order_id = NEW.id AND staff_id = NEW.tip_staff_id AND type = 'earned'
  );

  -- Upsert staff_tips wallet
  INSERT INTO public.staff_tips (restaurant_id, staff_id, balance, total_earned, total_paid_out)
  VALUES (NEW.restaurant_id, NEW.tip_staff_id, NEW.tip_amount, NEW.tip_amount, 0)
  ON CONFLICT (staff_id) DO UPDATE
  SET balance = public.staff_tips.balance + EXCLUDED.balance,
      total_earned = public.staff_tips.total_earned + EXCLUDED.total_earned,
      updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_tip_credit ON public.orders;
CREATE TRIGGER trg_order_tip_credit
AFTER INSERT ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_tip_credit();

-- Same for POS sales
CREATE OR REPLACE FUNCTION public.handle_pos_sale_tip_credit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.tip_amount IS NULL OR NEW.tip_amount <= 0 OR NEW.tip_staff_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.tip_transactions (restaurant_id, staff_id, pos_sale_id, amount, type, source, note)
  SELECT NEW.restaurant_id, NEW.tip_staff_id, NEW.id, NEW.tip_amount, 'earned', 'pos', NULL
  WHERE NOT EXISTS (
    SELECT 1 FROM public.tip_transactions
    WHERE pos_sale_id = NEW.id AND staff_id = NEW.tip_staff_id AND type = 'earned'
  );

  INSERT INTO public.staff_tips (restaurant_id, staff_id, balance, total_earned, total_paid_out)
  VALUES (NEW.restaurant_id, NEW.tip_staff_id, NEW.tip_amount, NEW.tip_amount, 0)
  ON CONFLICT (staff_id) DO UPDATE
  SET balance = public.staff_tips.balance + EXCLUDED.balance,
      total_earned = public.staff_tips.total_earned + EXCLUDED.total_earned,
      updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pos_tip_credit ON public.pos_sales;
CREATE TRIGGER trg_pos_tip_credit
AFTER INSERT ON public.pos_sales
FOR EACH ROW
EXECUTE FUNCTION public.handle_pos_sale_tip_credit();

-- Backfill: existing orders with tip but no tip_transaction
INSERT INTO public.tip_transactions (restaurant_id, staff_id, order_id, amount, type, source)
SELECT o.restaurant_id, o.tip_staff_id, o.id, o.tip_amount, 'earned', 'order'
FROM public.orders o
WHERE o.tip_amount > 0
  AND o.tip_staff_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.tip_transactions t
    WHERE t.order_id = o.id AND t.staff_id = o.tip_staff_id AND t.type = 'earned'
  );

INSERT INTO public.tip_transactions (restaurant_id, staff_id, pos_sale_id, amount, type, source)
SELECT p.restaurant_id, p.tip_staff_id, p.id, p.tip_amount, 'earned', 'pos'
FROM public.pos_sales p
WHERE p.tip_amount > 0
  AND p.tip_staff_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.tip_transactions t
    WHERE t.pos_sale_id = p.id AND t.staff_id = p.tip_staff_id AND t.type = 'earned'
  );

-- Rebuild staff_tips wallets from tip_transactions (correct totals)
INSERT INTO public.staff_tips (restaurant_id, staff_id, balance, total_earned, total_paid_out)
SELECT
  t.restaurant_id,
  t.staff_id,
  COALESCE(SUM(CASE WHEN t.type = 'earned' THEN t.amount ELSE -t.amount END), 0) AS balance,
  COALESCE(SUM(CASE WHEN t.type = 'earned' THEN t.amount ELSE 0 END), 0) AS total_earned,
  COALESCE(SUM(CASE WHEN t.type = 'payout' THEN t.amount ELSE 0 END), 0) AS total_paid_out
FROM public.tip_transactions t
GROUP BY t.restaurant_id, t.staff_id
ON CONFLICT (staff_id) DO UPDATE
SET balance = EXCLUDED.balance,
    total_earned = EXCLUDED.total_earned,
    total_paid_out = EXCLUDED.total_paid_out,
    updated_at = now();