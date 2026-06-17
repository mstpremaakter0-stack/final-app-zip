
-- Idempotency index
CREATE UNIQUE INDEX IF NOT EXISTS uniq_inventory_tx_order_type
  ON public.inventory_transactions(order_id, type)
  WHERE order_id IS NOT NULL AND type IN ('sale'::inventory_tx_type, 'restore'::inventory_tx_type);

-- Deduct
CREATE OR REPLACE FUNCTION public.deduct_inventory_for_order(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id uuid;
  rec RECORD;
  v_used numeric;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.orders WHERE id = p_order_id;
  IF v_restaurant_id IS NULL THEN RETURN; END IF;

  IF EXISTS (
    SELECT 1 FROM public.inventory_transactions
    WHERE order_id = p_order_id AND type = 'sale'::inventory_tx_type
  ) THEN
    RETURN;
  END IF;

  FOR rec IN
    SELECT
      mr.inventory_item_id,
      oi.menu_item_id,
      (mr.quantity_used * oi.quantity)::numeric AS used_qty,
      ii.cost_per_unit
    FROM public.order_items oi
    JOIN public.menu_recipes mr ON mr.menu_item_id = oi.menu_item_id
    JOIN public.inventory_items ii ON ii.id = mr.inventory_item_id
    WHERE oi.order_id = p_order_id
      AND ii.restaurant_id = v_restaurant_id
      AND ii.is_active = true
  LOOP
    v_used := COALESCE(rec.used_qty, 0);
    IF v_used <= 0 THEN CONTINUE; END IF;

    UPDATE public.inventory_items
    SET current_stock = GREATEST(0, current_stock - v_used),
        updated_at = now()
    WHERE id = rec.inventory_item_id;

    INSERT INTO public.inventory_transactions
      (restaurant_id, inventory_item_id, menu_item_id, order_id, quantity, type, unit_cost, total_cost, note)
    VALUES
      (v_restaurant_id, rec.inventory_item_id, rec.menu_item_id, p_order_id,
       v_used, 'sale'::inventory_tx_type, rec.cost_per_unit,
       COALESCE(rec.cost_per_unit, 0) * v_used, 'Auto-deducted on order preparing');
  END LOOP;
END;
$$;

-- Restore
CREATE OR REPLACE FUNCTION public.restore_inventory_for_order(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id uuid;
  rec RECORD;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.orders WHERE id = p_order_id;
  IF v_restaurant_id IS NULL THEN RETURN; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.inventory_transactions
    WHERE order_id = p_order_id AND type = 'sale'::inventory_tx_type
  ) THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.inventory_transactions
    WHERE order_id = p_order_id AND type = 'restore'::inventory_tx_type
  ) THEN
    RETURN;
  END IF;

  FOR rec IN
    SELECT inventory_item_id, menu_item_id, quantity, unit_cost
    FROM public.inventory_transactions
    WHERE order_id = p_order_id AND type = 'sale'::inventory_tx_type
  LOOP
    UPDATE public.inventory_items
    SET current_stock = current_stock + rec.quantity,
        updated_at = now()
    WHERE id = rec.inventory_item_id;

    INSERT INTO public.inventory_transactions
      (restaurant_id, inventory_item_id, menu_item_id, order_id, quantity, type, unit_cost, total_cost, note)
    VALUES
      (v_restaurant_id, rec.inventory_item_id, rec.menu_item_id, p_order_id,
       rec.quantity, 'restore'::inventory_tx_type, rec.unit_cost,
       COALESCE(rec.unit_cost, 0) * rec.quantity, 'Auto-restored on order cancellation');
  END LOOP;
END;
$$;

-- Trigger
CREATE OR REPLACE FUNCTION public.handle_order_inventory_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'preparing'::order_status AND OLD.status <> 'preparing'::order_status THEN
      PERFORM public.deduct_inventory_for_order(NEW.id);
    END IF;
    IF NEW.status = 'cancelled'::order_status AND OLD.status <> 'cancelled'::order_status THEN
      PERFORM public.restore_inventory_for_order(NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_inventory_sync ON public.orders;
CREATE TRIGGER trg_orders_inventory_sync
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.handle_order_inventory_sync();
