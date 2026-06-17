-- Index for fast unassigned-order lookup
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status_assigned
  ON public.orders (restaurant_id, status, assigned_staff_id);

-- ============================================
-- 1. PIN-based staff verification (no auth required)
-- Returns staff info if PIN matches; frontend stores result in localStorage as session
-- ============================================
CREATE OR REPLACE FUNCTION public.staff_verify_pin(_slug text, _pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant public.restaurants;
  v_staff public.staff_members;
BEGIN
  SELECT * INTO v_restaurant FROM public.restaurants WHERE slug = _slug;
  IF v_restaurant IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'restaurant_not_found');
  END IF;

  SELECT * INTO v_staff FROM public.staff_members
    WHERE restaurant_id = v_restaurant.id
      AND pin_code = _pin
      AND is_active = TRUE
    LIMIT 1;

  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'staff_id', v_staff.id,
    'name', v_staff.name,
    'staff_role', v_staff.staff_role,
    'restaurant_id', v_restaurant.id,
    'restaurant_name', v_restaurant.name,
    'restaurant_slug', v_restaurant.slug,
    'primary_color', v_restaurant.primary_color
  );
END;
$$;

-- ============================================
-- 2. Free-for-all order claim by staff (PIN-verified, no auth)
-- ============================================
CREATE OR REPLACE FUNCTION public.staff_claim_order(_staff_id uuid, _pin text, _order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff public.staff_members;
  v_order public.orders;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members
    WHERE id = _staff_id AND pin_code = _pin AND is_active = TRUE;
  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF v_order.restaurant_id <> v_staff.restaurant_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'wrong_restaurant');
  END IF;
  IF v_order.assigned_staff_id IS NOT NULL AND v_order.assigned_staff_id <> _staff_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_claimed');
  END IF;

  UPDATE public.orders SET assigned_staff_id = _staff_id WHERE id = _order_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================
-- 3. Staff updates order status (PIN-verified)
-- ============================================
CREATE OR REPLACE FUNCTION public.staff_update_order_status(_staff_id uuid, _pin text, _order_id uuid, _status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff public.staff_members;
  v_order public.orders;
BEGIN
  IF _status NOT IN ('pending','preparing','ready','served','cancelled') THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_status');
  END IF;

  SELECT * INTO v_staff FROM public.staff_members
    WHERE id = _staff_id AND pin_code = _pin AND is_active = TRUE;
  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF v_order.restaurant_id <> v_staff.restaurant_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'wrong_restaurant');
  END IF;

  UPDATE public.orders
    SET status = _status::order_status,
        served_at = CASE WHEN _status = 'served' AND served_at IS NULL THEN now() ELSE served_at END
    WHERE id = _order_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================
-- 4. Staff dismisses a waiter call (PIN-verified)
-- ============================================
CREATE OR REPLACE FUNCTION public.staff_dismiss_waiter_call(_staff_id uuid, _pin text, _call_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff public.staff_members;
  v_call public.waiter_calls;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members
    WHERE id = _staff_id AND pin_code = _pin AND is_active = TRUE;
  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_call FROM public.waiter_calls WHERE id = _call_id;
  IF v_call IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'call_not_found');
  END IF;
  IF v_call.restaurant_id <> v_staff.restaurant_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'wrong_restaurant');
  END IF;

  UPDATE public.waiter_calls SET status = 'done' WHERE id = _call_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================
-- 5. PIN-based attendance toggle wrapper (already exists as pin_check_in_out)
-- 6. Get staff dashboard data in one call
-- ============================================
CREATE OR REPLACE FUNCTION public.staff_get_dashboard(_staff_id uuid, _pin text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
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

  -- Active orders (pending, preparing, ready) for restaurant
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'table_number', o.table_number,
    'customer_name', o.customer_name,
    'status', o.status,
    'total', o.total,
    'created_at', o.created_at,
    'assigned_staff_id', o.assigned_staff_id,
    'assigned_staff_name', sm.name,
    'order_items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', oi.id, 'name', oi.name, 'quantity', oi.quantity, 'price', oi.price))
      FROM public.order_items oi WHERE oi.order_id = o.id
    ), '[]'::jsonb)
  ) ORDER BY o.created_at DESC), '[]'::jsonb)
  INTO v_orders
  FROM public.orders o
  LEFT JOIN public.staff_members sm ON sm.id = o.assigned_staff_id
  WHERE o.restaurant_id = v_staff.restaurant_id
    AND o.status IN ('pending','preparing','ready');

  -- Pending waiter calls
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', wc.id,
    'table_number', wc.table_number,
    'created_at', wc.created_at
  ) ORDER BY wc.created_at DESC), '[]'::jsonb)
  INTO v_calls
  FROM public.waiter_calls wc
  WHERE wc.restaurant_id = v_staff.restaurant_id
    AND wc.status = 'pending';

  -- Current open attendance
  SELECT to_jsonb(att) INTO v_attendance FROM (
    SELECT id, check_in_at, check_out_at
    FROM public.staff_attendance
    WHERE staff_id = _staff_id AND check_out_at IS NULL
    ORDER BY check_in_at DESC LIMIT 1
  ) att;

  -- Today total minutes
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

-- ============================================
-- 7. PIN-toggle attendance for self (uses existing pin_check_in_out logic but staff-scoped)
-- Already exists: pin_check_in_out(_restaurant_id, _pin) — reusable from staff dashboard
-- ============================================