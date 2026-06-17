-- Add 'staff' to app_role enum
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'staff';

-- Staff role enum for staff_members table (job role, not auth role)
DO $$ BEGIN
  CREATE TYPE public.staff_role AS ENUM ('waiter', 'chef', 'manager', 'cashier', 'cleaner', 'other');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============== STAFF MEMBERS ==============
CREATE TABLE IF NOT EXISTS public.staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  user_id UUID, -- linked auth user (nullable, for PIN-only staff)
  name TEXT NOT NULL,
  phone TEXT,
  pin_code TEXT, -- 4-6 digit PIN for shared device check-in
  staff_role public.staff_role NOT NULL DEFAULT 'waiter',
  hourly_rate NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, pin_code)
);

CREATE INDEX IF NOT EXISTS idx_staff_restaurant ON public.staff_members(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_staff_user ON public.staff_members(user_id);

ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage staff" ON public.staff_members
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Staff view own record" ON public.staff_members
  FOR SELECT USING (user_id = auth.uid());

CREATE TRIGGER staff_members_updated_at
  BEFORE UPDATE ON public.staff_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============== STAFF ATTENDANCE ==============
CREATE TABLE IF NOT EXISTS public.staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_out_at TIMESTAMPTZ,
  total_minutes INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_staff ON public.staff_attendance(staff_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_restaurant ON public.staff_attendance(restaurant_id, check_in_at DESC);

ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view all attendance" ON public.staff_attendance
  FOR SELECT USING (owns_restaurant(restaurant_id));

CREATE POLICY "Owner manage attendance" ON public.staff_attendance
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Staff view own attendance" ON public.staff_attendance
  FOR SELECT USING (
    EXISTS(SELECT 1 FROM public.staff_members sm WHERE sm.id = staff_id AND sm.user_id = auth.uid())
  );

-- ============== ORDER ASSIGNMENTS ==============
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS assigned_staff_id UUID REFERENCES public.staff_members(id) ON DELETE SET NULL;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS served_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_staff ON public.orders(assigned_staff_id, created_at DESC);

-- Allow assigned staff to view their orders
CREATE POLICY "Staff view assigned orders" ON public.orders
  FOR SELECT USING (
    assigned_staff_id IS NOT NULL AND
    EXISTS(SELECT 1 FROM public.staff_members sm WHERE sm.id = orders.assigned_staff_id AND sm.user_id = auth.uid())
  );

CREATE POLICY "Staff update assigned orders" ON public.orders
  FOR UPDATE USING (
    assigned_staff_id IS NOT NULL AND
    EXISTS(SELECT 1 FROM public.staff_members sm WHERE sm.id = orders.assigned_staff_id AND sm.user_id = auth.uid())
  );

-- ============== TRIGGER: auto served_at on status='served' ==============
CREATE OR REPLACE FUNCTION public.mark_order_served_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'served' AND (OLD.status IS DISTINCT FROM 'served') AND NEW.served_at IS NULL THEN
    NEW.served_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_served_at ON public.orders;
CREATE TRIGGER trg_orders_served_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.mark_order_served_at();

-- ============== RPC: staff_check_in ==============
CREATE OR REPLACE FUNCTION public.staff_check_in(_staff_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_staff public.staff_members;
  v_open_id UUID;
  v_attendance_id UUID;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members WHERE id = _staff_id;
  IF v_staff IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'staff_not_found'); END IF;

  -- Authorization: owner OR the staff themselves
  IF NOT (owns_restaurant(v_staff.restaurant_id) OR v_staff.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  IF NOT v_staff.is_active THEN
    RETURN jsonb_build_object('success', false, 'error', 'staff_inactive');
  END IF;

  -- Already checked in?
  SELECT id INTO v_open_id FROM public.staff_attendance
    WHERE staff_id = _staff_id AND check_out_at IS NULL LIMIT 1;
  IF v_open_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_checked_in', 'attendance_id', v_open_id);
  END IF;

  INSERT INTO public.staff_attendance (staff_id, restaurant_id)
  VALUES (_staff_id, v_staff.restaurant_id)
  RETURNING id INTO v_attendance_id;

  RETURN jsonb_build_object('success', true, 'attendance_id', v_attendance_id);
END;
$$;

-- ============== RPC: staff_check_out ==============
CREATE OR REPLACE FUNCTION public.staff_check_out(_staff_id UUID, _notes TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_staff public.staff_members;
  v_attendance public.staff_attendance;
  v_minutes INTEGER;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members WHERE id = _staff_id;
  IF v_staff IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'staff_not_found'); END IF;

  IF NOT (owns_restaurant(v_staff.restaurant_id) OR v_staff.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO v_attendance FROM public.staff_attendance
    WHERE staff_id = _staff_id AND check_out_at IS NULL
    ORDER BY check_in_at DESC LIMIT 1;
  IF v_attendance IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_checked_in');
  END IF;

  v_minutes := EXTRACT(EPOCH FROM (now() - v_attendance.check_in_at))::INTEGER / 60;

  UPDATE public.staff_attendance
    SET check_out_at = now(), total_minutes = v_minutes, notes = COALESCE(_notes, notes)
    WHERE id = v_attendance.id;

  RETURN jsonb_build_object('success', true, 'total_minutes', v_minutes);
END;
$$;

-- ============== RPC: pin_check_in (for shared device) ==============
CREATE OR REPLACE FUNCTION public.pin_check_in_out(_restaurant_id UUID, _pin TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_staff public.staff_members;
  v_open_id UUID;
  v_minutes INTEGER;
  v_attendance_id UUID;
BEGIN
  SELECT * INTO v_staff FROM public.staff_members
    WHERE restaurant_id = _restaurant_id AND pin_code = _pin AND is_active = TRUE;
  IF v_staff IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  -- Toggle: if open attendance exists, check out; else check in
  SELECT id INTO v_open_id FROM public.staff_attendance
    WHERE staff_id = v_staff.id AND check_out_at IS NULL LIMIT 1;

  IF v_open_id IS NOT NULL THEN
    v_minutes := EXTRACT(EPOCH FROM (now() - (SELECT check_in_at FROM public.staff_attendance WHERE id = v_open_id)))::INTEGER / 60;
    UPDATE public.staff_attendance
      SET check_out_at = now(), total_minutes = v_minutes
      WHERE id = v_open_id;
    RETURN jsonb_build_object('success', true, 'action', 'checked_out', 'staff_name', v_staff.name, 'total_minutes', v_minutes);
  ELSE
    INSERT INTO public.staff_attendance (staff_id, restaurant_id)
      VALUES (v_staff.id, v_staff.restaurant_id)
      RETURNING id INTO v_attendance_id;
    RETURN jsonb_build_object('success', true, 'action', 'checked_in', 'staff_name', v_staff.name, 'attendance_id', v_attendance_id);
  END IF;
END;
$$;

-- ============== RPC: assign_order_to_staff ==============
CREATE OR REPLACE FUNCTION public.assign_order_to_staff(_order_id UUID, _staff_id UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_restaurant_id UUID;
  v_staff_restaurant_id UUID;
BEGIN
  SELECT restaurant_id INTO v_restaurant_id FROM public.orders WHERE id = _order_id;
  IF v_restaurant_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'order_not_found'); END IF;

  IF NOT owns_restaurant(v_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  IF _staff_id IS NOT NULL THEN
    SELECT restaurant_id INTO v_staff_restaurant_id FROM public.staff_members WHERE id = _staff_id;
    IF v_staff_restaurant_id IS DISTINCT FROM v_restaurant_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'staff_restaurant_mismatch');
    END IF;
  END IF;

  UPDATE public.orders SET assigned_staff_id = _staff_id WHERE id = _order_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============== RPC: get_staff_performance ==============
CREATE OR REPLACE FUNCTION public.get_staff_performance(_restaurant_id UUID, _days INTEGER DEFAULT 30)
RETURNS TABLE(
  staff_id UUID,
  name TEXT,
  staff_role public.staff_role,
  total_orders BIGINT,
  served_orders BIGINT,
  avg_serve_minutes NUMERIC,
  total_hours NUMERIC,
  total_revenue NUMERIC,
  attendance_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    sm.id AS staff_id,
    sm.name,
    sm.staff_role,
    COALESCE(o_stats.total_orders, 0) AS total_orders,
    COALESCE(o_stats.served_orders, 0) AS served_orders,
    o_stats.avg_serve_minutes,
    COALESCE(a_stats.total_hours, 0) AS total_hours,
    COALESCE(o_stats.total_revenue, 0) AS total_revenue,
    COALESCE(a_stats.attendance_count, 0) AS attendance_count
  FROM public.staff_members sm
  LEFT JOIN LATERAL (
    SELECT
      COUNT(*)::BIGINT AS total_orders,
      COUNT(*) FILTER (WHERE status = 'served')::BIGINT AS served_orders,
      ROUND(AVG(EXTRACT(EPOCH FROM (served_at - created_at))/60) FILTER (WHERE served_at IS NOT NULL)::NUMERIC, 1) AS avg_serve_minutes,
      SUM(total) FILTER (WHERE status <> 'cancelled') AS total_revenue
    FROM public.orders
    WHERE assigned_staff_id = sm.id
      AND created_at >= now() - (_days || ' days')::interval
  ) o_stats ON TRUE
  LEFT JOIN LATERAL (
    SELECT
      ROUND(SUM(COALESCE(total_minutes, 0))::NUMERIC / 60, 1) AS total_hours,
      COUNT(*)::BIGINT AS attendance_count
    FROM public.staff_attendance
    WHERE staff_id = sm.id
      AND check_in_at >= now() - (_days || ' days')::interval
  ) a_stats ON TRUE
  WHERE sm.restaurant_id = _restaurant_id
    AND owns_restaurant(_restaurant_id)
  ORDER BY total_orders DESC, sm.name;
$$;

-- ============== Feature matrix entry ==============
INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES
  ('staff_management', 'Staff Attendance & Performance', 'Track staff check-in, assign orders, performance dashboard', FALSE, FALSE, TRUE, TRUE, 70)
ON CONFLICT (feature_key) DO UPDATE SET label = EXCLUDED.label, description = EXCLUDED.description;