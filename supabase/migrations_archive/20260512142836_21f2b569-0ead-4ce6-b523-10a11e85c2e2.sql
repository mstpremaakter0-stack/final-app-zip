ALTER TABLE public.pos_sales
  ADD COLUMN IF NOT EXISTS order_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pos_sales_order_id_unique
  ON public.pos_sales(order_id)
  WHERE order_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_mirror_pos_sale_to_order ON public.pos_sales;
DROP TRIGGER IF EXISTS trg_mirror_pos_sale_item_to_order ON public.pos_sale_items;

CREATE OR REPLACE FUNCTION public.mirror_pos_sale_item_to_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_sale public.pos_sales;
  v_order_id uuid;
  v_payment_method payment_method;
BEGIN
  SELECT * INTO v_sale
  FROM public.pos_sales
  WHERE id = NEW.sale_id
  FOR UPDATE;

  IF v_sale IS NULL THEN
    RETURN NEW;
  END IF;

  v_order_id := v_sale.order_id;

  IF v_order_id IS NULL THEN
    v_order_id := gen_random_uuid();
    v_payment_method := CASE v_sale.payment_method
      WHEN 'bkash' THEN 'bkash'::payment_method
      WHEN 'nagad' THEN 'nagad'::payment_method
      ELSE 'cash_at_restaurant'::payment_method
    END;

    INSERT INTO public.orders (
      id,
      restaurant_id,
      table_number,
      customer_name,
      customer_phone,
      status,
      source,
      order_type,
      total,
      payment_method,
      payment_status,
      tip_amount,
      tip_staff_id,
      assigned_staff_id,
      created_at
    ) VALUES (
      v_order_id,
      v_sale.restaurant_id,
      0,
      COALESCE(NULLIF(v_sale.customer_name, ''), 'Counter'),
      v_sale.customer_phone,
      'preparing',
      'pos',
      'dine_in',
      v_sale.total,
      v_payment_method,
      'verified',
      COALESCE(v_sale.tip_amount, 0),
      v_sale.tip_staff_id,
      v_sale.recorded_by_staff_id,
      v_sale.created_at
    );

    UPDATE public.pos_sales
      SET order_id = v_order_id
      WHERE id = v_sale.id;
  END IF;

  INSERT INTO public.order_items (order_id, menu_item_id, name, price, quantity)
  SELECT v_order_id, NEW.menu_item_id, NEW.name, NEW.price, NEW.quantity
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.order_items oi
    WHERE oi.order_id = v_order_id
      AND COALESCE(oi.menu_item_id, '00000000-0000-0000-0000-000000000000'::uuid) = COALESCE(NEW.menu_item_id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND oi.name = NEW.name
      AND oi.price = NEW.price
      AND oi.quantity = NEW.quantity
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_mirror_pos_sale_item_to_order
  AFTER INSERT ON public.pos_sale_items
  FOR EACH ROW EXECUTE FUNCTION public.mirror_pos_sale_item_to_order();