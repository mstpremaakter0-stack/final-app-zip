-- Make credit deduction non-blocking and source-aware for all order entry points
CREATE OR REPLACE FUNCTION public.process_order_fee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_fee numeric;
  v_pct numeric;
  v_balance numeric;
  v_neg_limit numeric;
  v_mode text;
  v_restaurant_pct numeric;
BEGIN
  SELECT billing_mode, platform_fee_percent
    INTO v_mode, v_restaurant_pct
    FROM public.restaurants WHERE id = NEW.restaurant_id;

  IF v_mode = 'subscription' THEN
    NEW.platform_fee := 0;
    RETURN NEW;
  END IF;

  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  v_fee := ROUND((COALESCE(NEW.total, 0) * v_pct / 100)::numeric, 2);
  NEW.platform_fee := v_fee;

  IF v_fee <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  -- Do not block orders when credits are low; keep deducting so admin balance/dues stay accurate.
  UPDATE public.restaurant_credits
    SET balance = balance - v_fee, updated_at = now()
    WHERE restaurant_id = NEW.restaurant_id;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.process_reservation_fee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_fee numeric;
  v_pct numeric;
  v_balance numeric;
  v_neg_limit numeric;
  v_mode text;
  v_restaurant_pct numeric;
  v_base numeric;
BEGIN
  SELECT billing_mode, platform_fee_percent
    INTO v_mode, v_restaurant_pct
    FROM public.restaurants WHERE id = NEW.restaurant_id;

  IF v_mode = 'subscription' THEN
    RETURN NEW;
  END IF;

  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  v_base := COALESCE(NEW.advance_amount, 0);
  IF v_base <= 0 THEN
    v_base := 100;
  END IF;

  v_fee := ROUND((v_base * v_pct / 100)::numeric, 2);

  IF v_fee <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  -- Do not block booking creation when credits are low; keep deducting in realtime.
  UPDATE public.restaurant_credits
    SET balance = balance - v_fee, updated_at = now()
    WHERE restaurant_id = NEW.restaurant_id;

  INSERT INTO public.credit_transactions (restaurant_id, type, amount, status, admin_note, approved_at)
  VALUES (NEW.restaurant_id, 'fee', -v_fee, 'approved', 'Reservation fee', now());

  RETURN NEW;
END;
$$;

-- Allow booking/reservation orders as a distinct source for badges and filtering
CREATE OR REPLACE FUNCTION public.validate_order_source()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.source NOT IN ('qr','pos','external','phone','booking','reservation') THEN
    RAISE EXCEPTION 'Invalid order source: %', NEW.source;
  END IF;
  IF NEW.delivery_status IS NOT NULL AND NEW.delivery_status NOT IN ('pending','assigned','out_for_delivery','delivered','cancelled') THEN
    RAISE EXCEPTION 'Invalid delivery_status: %', NEW.delivery_status;
  END IF;
  RETURN NEW;
END;
$$;

-- Ensure pre-orders carry an explicit source
CREATE OR REPLACE FUNCTION public.place_preorder(_payload jsonb, _items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_order_id uuid;
  v_pickup_code text;
  v_restaurant_id uuid;
  v_item jsonb;
BEGIN
  v_restaurant_id := (_payload->>'restaurant_id')::uuid;
  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'restaurant_id required');
  END IF;

  v_order_id := COALESCE((_payload->>'id')::uuid, gen_random_uuid());
  v_pickup_code := _payload->>'pickup_code';

  INSERT INTO public.orders (
    id,
    restaurant_id,
    customer_name,
    customer_phone,
    table_number,
    total,
    status,
    device_id,
    order_type,
    scheduled_at,
    payment_method,
    payment_status,
    payment_trx_id,
    payment_sender_number,
    pickup_code,
    source
  ) VALUES (
    v_order_id,
    v_restaurant_id,
    COALESCE(_payload->>'customer_name', 'Guest'),
    _payload->>'customer_phone',
    COALESCE((_payload->>'table_number')::int, 0),
    COALESCE((_payload->>'total')::numeric, 0),
    'pending',
    _payload->>'device_id',
    COALESCE((_payload->>'order_type')::order_type, 'pre_order_takeaway'::order_type),
    (_payload->>'scheduled_at')::timestamptz,
    COALESCE((_payload->>'payment_method')::payment_method, 'bkash'::payment_method),
    COALESCE((_payload->>'payment_status')::payment_status, 'paid_pending_verify'::payment_status),
    _payload->>'payment_trx_id',
    _payload->>'payment_sender_number',
    v_pickup_code,
    'qr'
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    INSERT INTO public.order_items (order_id, menu_item_id, name, price, quantity)
    VALUES (
      v_order_id,
      NULLIF(v_item->>'menu_item_id','')::uuid,
      v_item->>'name',
      (v_item->>'price')::numeric,
      (v_item->>'quantity')::int
    );
  END LOOP;

  RETURN jsonb_build_object('success', true, 'order_id', v_order_id, 'pickup_code', v_pickup_code);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Backend mirror: every POS sale becomes an active order for kitchen/staff/dashboard, even if frontend mirror misses.
CREATE OR REPLACE FUNCTION public.mirror_pos_sale_to_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_order_id uuid;
  v_payment_method payment_method;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.orders
    WHERE restaurant_id = NEW.restaurant_id
      AND source = 'pos'
      AND created_at >= NEW.created_at - interval '2 minutes'
      AND created_at <= NEW.created_at + interval '2 minutes'
      AND total = NEW.total
      AND COALESCE(customer_name, '') = COALESCE(NULLIF(NEW.customer_name, ''), 'Counter')
  ) THEN
    RETURN NEW;
  END IF;

  v_order_id := gen_random_uuid();
  v_payment_method := CASE NEW.payment_method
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
    NEW.restaurant_id,
    0,
    COALESCE(NULLIF(NEW.customer_name, ''), 'Counter'),
    NEW.customer_phone,
    'preparing',
    'pos',
    'dine_in',
    NEW.total,
    v_payment_method,
    'verified',
    COALESCE(NEW.tip_amount, 0),
    NEW.tip_staff_id,
    NEW.recorded_by_staff_id,
    NEW.created_at
  );

  INSERT INTO public.order_items (order_id, menu_item_id, name, price, quantity)
  SELECT v_order_id, psi.menu_item_id, psi.name, psi.price, psi.quantity
  FROM public.pos_sale_items psi
  WHERE psi.sale_id = NEW.id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mirror_pos_sale_to_order ON public.pos_sales;
CREATE TRIGGER trg_mirror_pos_sale_to_order
  AFTER INSERT ON public.pos_sales
  FOR EACH ROW EXECUTE FUNCTION public.mirror_pos_sale_to_order();

-- Staff/kitchen dashboard payload now includes source + pre-order fields for correct badges/actions.
CREATE OR REPLACE FUNCTION public.staff_get_dashboard(_staff_id uuid, _pin text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_staff public.staff_members;
  v_orders jsonb;
  v_calls jsonb;
  v_attendance jsonb;
  v_today_minutes integer;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members
    WHERE id = _staff_id AND pin_code = _pin AND is_active = TRUE;
  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'table_number', o.table_number,
    'customer_name', o.customer_name,
    'status', o.status,
    'total', o.total,
    'created_at', o.created_at,
    'assigned_staff_id', o.assigned_staff_id,
    'assigned_staff_name', sm.name,
    'order_type', o.order_type,
    'pickup_code', o.pickup_code,
    'scheduled_at', o.scheduled_at,
    'source', o.source,
    'order_items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', oi.id, 'name', oi.name, 'quantity', oi.quantity, 'price', oi.price))
      FROM public.order_items oi WHERE oi.order_id = o.id
    ), '[]'::jsonb)
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_orders
  FROM public.orders o
  LEFT JOIN public.staff_members sm ON sm.id = o.assigned_staff_id
  WHERE o.restaurant_id = v_staff.restaurant_id
    AND o.status IN ('pending','confirmed','preparing','ready');

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', wc.id,
    'table_number', wc.table_number,
    'created_at', wc.created_at
  ) ORDER BY wc.created_at DESC), '[]'::jsonb)
  INTO v_calls
  FROM public.waiter_calls wc
  WHERE wc.restaurant_id = v_staff.restaurant_id
    AND wc.status = 'pending';

  SELECT to_jsonb(att) INTO v_attendance FROM (
    SELECT id, check_in_at, check_out_at
    FROM public.staff_attendance
    WHERE staff_id = _staff_id AND check_out_at IS NULL
    ORDER BY check_in_at DESC LIMIT 1
  ) att;

  SELECT COALESCE(SUM(
    CASE WHEN check_out_at IS NULL THEN EXTRACT(EPOCH FROM (now() - check_in_at))::int / 60
         ELSE total_minutes END
  ), 0)::int INTO v_today_minutes
  FROM public.staff_attendance
  WHERE staff_id = _staff_id AND check_in_at::date = CURRENT_DATE;

  RETURN jsonb_build_object(
    'success', true,
    'staff', jsonb_build_object('id', v_staff.id, 'name', v_staff.name, 'role', v_staff.staff_role, 'restaurant_id', v_staff.restaurant_id),
    'orders', v_orders,
    'calls', v_calls,
    'open_attendance', v_attendance,
    'today_minutes', v_today_minutes
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.staff_get_dashboard(uuid, text) TO anon, authenticated;