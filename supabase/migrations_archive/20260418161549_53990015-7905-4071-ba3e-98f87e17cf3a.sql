
-- ============================================
-- INVENTORY ITEMS TABLE
-- ============================================
CREATE TYPE public.inventory_unit AS ENUM ('kg', 'g', 'l', 'ml', 'pcs', 'pack', 'box');

CREATE TYPE public.inventory_tx_type AS ENUM ('purchase', 'sale', 'wastage', 'adjustment', 'initial');

CREATE TABLE public.inventory_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_bn TEXT,
  unit public.inventory_unit NOT NULL DEFAULT 'pcs',
  current_stock NUMERIC NOT NULL DEFAULT 0,
  low_stock_alert NUMERIC NOT NULL DEFAULT 0,
  cost_per_unit NUMERIC NOT NULL DEFAULT 0,
  supplier TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_inventory_items_restaurant ON public.inventory_items(restaurant_id);

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage inventory" ON public.inventory_items
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view inventory" ON public.inventory_items
  FOR SELECT USING (is_super_admin());

CREATE TRIGGER trg_inventory_items_updated
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================
-- MENU RECIPES TABLE
-- ============================================
CREATE TABLE public.menu_recipes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  menu_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  quantity_used NUMERIC NOT NULL CHECK (quantity_used > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(menu_item_id, inventory_item_id)
);

CREATE INDEX idx_menu_recipes_menu_item ON public.menu_recipes(menu_item_id);
CREATE INDEX idx_menu_recipes_inventory ON public.menu_recipes(inventory_item_id);

ALTER TABLE public.menu_recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage recipes" ON public.menu_recipes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.menu_items mi
            WHERE mi.id = menu_item_id AND owns_restaurant(mi.restaurant_id))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.menu_items mi
            WHERE mi.id = menu_item_id AND owns_restaurant(mi.restaurant_id))
  );

CREATE POLICY "Super admin view recipes" ON public.menu_recipes
  FOR SELECT USING (is_super_admin());

CREATE TRIGGER trg_menu_recipes_updated
  BEFORE UPDATE ON public.menu_recipes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================
-- INVENTORY TRANSACTIONS TABLE
-- ============================================
CREATE TABLE public.inventory_transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  type public.inventory_tx_type NOT NULL,
  quantity NUMERIC NOT NULL,
  unit_cost NUMERIC,
  total_cost NUMERIC,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  note TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_inventory_tx_restaurant ON public.inventory_transactions(restaurant_id, created_at DESC);
CREATE INDEX idx_inventory_tx_item ON public.inventory_transactions(inventory_item_id, created_at DESC);

ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;

-- Block direct writes — only RPCs can insert
CREATE POLICY "Block direct inventory tx writes" ON public.inventory_transactions
  FOR INSERT WITH CHECK (false);

CREATE POLICY "Owner view own inventory tx" ON public.inventory_transactions
  FOR SELECT USING (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view inventory tx" ON public.inventory_transactions
  FOR SELECT USING (is_super_admin());

-- ============================================
-- RPC: get_recipe_cost
-- ============================================
CREATE OR REPLACE FUNCTION public.get_recipe_cost(_menu_item_id UUID)
RETURNS NUMERIC
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(SUM(mr.quantity_used * ii.cost_per_unit), 0)
  FROM public.menu_recipes mr
  JOIN public.inventory_items ii ON ii.id = mr.inventory_item_id
  WHERE mr.menu_item_id = _menu_item_id;
$$;

-- ============================================
-- RPC: record_inventory_purchase
-- ============================================
CREATE OR REPLACE FUNCTION public.record_inventory_purchase(
  _inventory_item_id UUID,
  _quantity NUMERIC,
  _unit_cost NUMERIC,
  _note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_item public.inventory_items;
  v_total NUMERIC;
BEGIN
  SELECT * INTO v_item FROM public.inventory_items WHERE id = _inventory_item_id;
  IF v_item IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'item_not_found'); END IF;
  IF NOT owns_restaurant(v_item.restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;
  IF _quantity <= 0 THEN RETURN jsonb_build_object('success', false, 'error', 'invalid_quantity'); END IF;

  v_total := _quantity * COALESCE(_unit_cost, 0);

  UPDATE public.inventory_items
    SET current_stock = current_stock + _quantity,
        cost_per_unit = COALESCE(_unit_cost, cost_per_unit),
        updated_at = now()
    WHERE id = _inventory_item_id;

  INSERT INTO public.inventory_transactions
    (inventory_item_id, restaurant_id, type, quantity, unit_cost, total_cost, note, created_by)
  VALUES
    (_inventory_item_id, v_item.restaurant_id, 'purchase', _quantity, _unit_cost, v_total, _note, auth.uid());

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================
-- RPC: record_inventory_wastage
-- ============================================
CREATE OR REPLACE FUNCTION public.record_inventory_wastage(
  _inventory_item_id UUID,
  _quantity NUMERIC,
  _note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_item public.inventory_items;
BEGIN
  SELECT * INTO v_item FROM public.inventory_items WHERE id = _inventory_item_id;
  IF v_item IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'item_not_found'); END IF;
  IF NOT owns_restaurant(v_item.restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;
  IF _quantity <= 0 THEN RETURN jsonb_build_object('success', false, 'error', 'invalid_quantity'); END IF;

  UPDATE public.inventory_items
    SET current_stock = GREATEST(0, current_stock - _quantity),
        updated_at = now()
    WHERE id = _inventory_item_id;

  INSERT INTO public.inventory_transactions
    (inventory_item_id, restaurant_id, type, quantity, unit_cost, total_cost, note, created_by)
  VALUES
    (_inventory_item_id, v_item.restaurant_id, 'wastage', -_quantity, v_item.cost_per_unit,
     -_quantity * v_item.cost_per_unit, _note, auth.uid());

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================
-- RPC: adjust_inventory_stock (manual correction)
-- ============================================
CREATE OR REPLACE FUNCTION public.adjust_inventory_stock(
  _inventory_item_id UUID,
  _new_stock NUMERIC,
  _note TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_item public.inventory_items;
  v_diff NUMERIC;
BEGIN
  SELECT * INTO v_item FROM public.inventory_items WHERE id = _inventory_item_id;
  IF v_item IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'item_not_found'); END IF;
  IF NOT owns_restaurant(v_item.restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;
  IF _new_stock < 0 THEN RETURN jsonb_build_object('success', false, 'error', 'invalid_stock'); END IF;

  v_diff := _new_stock - v_item.current_stock;

  UPDATE public.inventory_items
    SET current_stock = _new_stock, updated_at = now()
    WHERE id = _inventory_item_id;

  INSERT INTO public.inventory_transactions
    (inventory_item_id, restaurant_id, type, quantity, unit_cost, total_cost, note, created_by)
  VALUES
    (_inventory_item_id, v_item.restaurant_id, 'adjustment', v_diff, v_item.cost_per_unit,
     v_diff * v_item.cost_per_unit, COALESCE(_note, 'Manual adjustment'), auth.uid());

  RETURN jsonb_build_object('success', true, 'difference', v_diff);
END;
$$;

-- ============================================
-- TRIGGER: auto-deduct on order
-- ============================================
CREATE OR REPLACE FUNCTION public.deduct_inventory_on_order()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_qty_needed NUMERIC;
BEGIN
  -- Only run when order moves to non-cancelled "live" state for first time
  -- Trigger on INSERT (initial) or UPDATE when status changes from cancelled→other (rare); we use INSERT for simplicity
  IF TG_OP = 'INSERT' AND NEW.status = 'cancelled' THEN RETURN NEW; END IF;

  FOR r IN
    SELECT oi.menu_item_id, oi.quantity, mr.inventory_item_id, mr.quantity_used, ii.cost_per_unit
    FROM public.order_items oi
    JOIN public.menu_recipes mr ON mr.menu_item_id = oi.menu_item_id
    JOIN public.inventory_items ii ON ii.id = mr.inventory_item_id
    WHERE oi.order_id = NEW.id
  LOOP
    v_qty_needed := r.quantity * r.quantity_used;

    UPDATE public.inventory_items
      SET current_stock = current_stock - v_qty_needed,
          updated_at = now()
      WHERE id = r.inventory_item_id;

    INSERT INTO public.inventory_transactions
      (inventory_item_id, restaurant_id, type, quantity, unit_cost, total_cost, order_id, menu_item_id, note)
    VALUES
      (r.inventory_item_id, NEW.restaurant_id, 'sale', -v_qty_needed, r.cost_per_unit,
       -v_qty_needed * r.cost_per_unit, NEW.id, r.menu_item_id,
       'Auto-deducted from order');
  END LOOP;

  RETURN NEW;
END;
$$;

-- Run AFTER order_items are inserted — use a deferred approach via order status
-- Simpler: trigger on order_items insert
CREATE OR REPLACE FUNCTION public.deduct_inventory_on_order_item()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_qty_needed NUMERIC;
  v_restaurant_id UUID;
  v_status TEXT;
BEGIN
  SELECT restaurant_id, status::text INTO v_restaurant_id, v_status
  FROM public.orders WHERE id = NEW.order_id;

  IF v_status = 'cancelled' THEN RETURN NEW; END IF;

  FOR r IN
    SELECT mr.inventory_item_id, mr.quantity_used, ii.cost_per_unit
    FROM public.menu_recipes mr
    JOIN public.inventory_items ii ON ii.id = mr.inventory_item_id
    WHERE mr.menu_item_id = NEW.menu_item_id
  LOOP
    v_qty_needed := NEW.quantity * r.quantity_used;

    UPDATE public.inventory_items
      SET current_stock = current_stock - v_qty_needed, updated_at = now()
      WHERE id = r.inventory_item_id;

    INSERT INTO public.inventory_transactions
      (inventory_item_id, restaurant_id, type, quantity, unit_cost, total_cost, order_id, menu_item_id, note)
    VALUES
      (r.inventory_item_id, v_restaurant_id, 'sale', -v_qty_needed, r.cost_per_unit,
       -v_qty_needed * r.cost_per_unit, NEW.order_id, NEW.menu_item_id,
       'Auto-deducted from order item');
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_deduct_inventory_on_order_item
  AFTER INSERT ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.deduct_inventory_on_order_item();

-- ============================================
-- RPC: get_low_stock_items
-- ============================================
CREATE OR REPLACE FUNCTION public.get_low_stock_items(_restaurant_id UUID)
RETURNS TABLE(
  id UUID, name TEXT, unit public.inventory_unit,
  current_stock NUMERIC, low_stock_alert NUMERIC, cost_per_unit NUMERIC
)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT id, name, unit, current_stock, low_stock_alert, cost_per_unit
  FROM public.inventory_items
  WHERE restaurant_id = _restaurant_id
    AND is_active = true
    AND current_stock <= low_stock_alert
    AND owns_restaurant(_restaurant_id)
  ORDER BY (current_stock / NULLIF(low_stock_alert, 0)) ASC;
$$;

-- ============================================
-- RPC: get_inventory_report
-- ============================================
CREATE OR REPLACE FUNCTION public.get_inventory_report(_restaurant_id UUID, _days INT DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_total_value NUMERIC;
  v_purchases NUMERIC;
  v_wastage NUMERIC;
  v_sales NUMERIC;
  v_low_count INT;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('error', 'not_authorized');
  END IF;

  SELECT COALESCE(SUM(current_stock * cost_per_unit), 0) INTO v_total_value
  FROM public.inventory_items WHERE restaurant_id = _restaurant_id AND is_active = true;

  SELECT
    COALESCE(SUM(CASE WHEN type = 'purchase' THEN total_cost END), 0),
    COALESCE(SUM(CASE WHEN type = 'wastage' THEN ABS(total_cost) END), 0),
    COALESCE(SUM(CASE WHEN type = 'sale' THEN ABS(total_cost) END), 0)
  INTO v_purchases, v_wastage, v_sales
  FROM public.inventory_transactions
  WHERE restaurant_id = _restaurant_id
    AND created_at >= now() - (_days || ' days')::interval;

  SELECT COUNT(*) INTO v_low_count
  FROM public.inventory_items
  WHERE restaurant_id = _restaurant_id AND is_active = true
    AND current_stock <= low_stock_alert;

  RETURN jsonb_build_object(
    'total_stock_value', v_total_value,
    'purchases_value', v_purchases,
    'wastage_value', v_wastage,
    'sales_cogs', v_sales,
    'low_stock_count', v_low_count
  );
END;
$$;

-- ============================================
-- TIER MATRIX SEED
-- ============================================
INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES
  ('inventory_management', 'Inventory & Recipe', 'Track raw materials, set recipes, auto-deduct on sale, wastage tracking', false, true, true, true, 100)
ON CONFLICT (feature_key) DO NOTHING;
