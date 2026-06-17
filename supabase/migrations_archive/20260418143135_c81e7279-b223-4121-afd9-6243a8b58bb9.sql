-- Phase 1: Expense Tracker + Analytics support
-- =============================================

-- 1) Expense categories enum + table
CREATE TYPE public.expense_category AS ENUM (
  'ingredients', 'utilities', 'rent', 'salary', 'equipment', 'marketing', 'maintenance', 'other'
);

CREATE TABLE public.restaurant_expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category public.expense_category NOT NULL DEFAULT 'other',
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  description TEXT,
  vendor TEXT,
  receipt_url TEXT,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_expenses_restaurant_date ON public.restaurant_expenses(restaurant_id, expense_date DESC);

ALTER TABLE public.restaurant_expenses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage expenses" ON public.restaurant_expenses
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view expenses" ON public.restaurant_expenses
  FOR SELECT USING (is_super_admin());

CREATE TRIGGER set_expenses_updated_at
  BEFORE UPDATE ON public.restaurant_expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- 2) Analytics RPC: item performance (top sellers, dead stock, revenue)
CREATE OR REPLACE FUNCTION public.get_item_analytics(
  _restaurant_id UUID,
  _days INTEGER DEFAULT 30
)
RETURNS TABLE (
  menu_item_id UUID,
  name TEXT,
  category TEXT,
  is_available BOOLEAN,
  total_qty BIGINT,
  total_revenue NUMERIC,
  order_count BIGINT,
  last_ordered_at TIMESTAMPTZ
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    mi.id AS menu_item_id,
    mi.name,
    mi.category,
    mi.is_available,
    COALESCE(SUM(oi.quantity), 0)::BIGINT AS total_qty,
    COALESCE(SUM(oi.quantity * oi.price), 0) AS total_revenue,
    COUNT(DISTINCT oi.order_id)::BIGINT AS order_count,
    MAX(o.created_at) AS last_ordered_at
  FROM public.menu_items mi
  LEFT JOIN public.order_items oi ON oi.menu_item_id = mi.id
  LEFT JOIN public.orders o ON o.id = oi.order_id
    AND o.restaurant_id = _restaurant_id
    AND o.status <> 'cancelled'
    AND o.created_at >= now() - (_days || ' days')::interval
  WHERE mi.restaurant_id = _restaurant_id
    AND owns_restaurant(_restaurant_id)
  GROUP BY mi.id, mi.name, mi.category, mi.is_available
  ORDER BY total_qty DESC, total_revenue DESC;
$$;


-- 3) Analytics RPC: P&L summary (revenue - fee - expenses = net profit)
CREATE OR REPLACE FUNCTION public.get_profit_loss(
  _restaurant_id UUID,
  _start_date DATE,
  _end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_revenue NUMERIC := 0;
  v_fees NUMERIC := 0;
  v_order_count BIGINT := 0;
  v_expenses NUMERIC := 0;
  v_expense_breakdown JSONB;
  v_daily JSONB;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('error', 'not_authorized');
  END IF;

  SELECT COALESCE(SUM(total), 0), COALESCE(SUM(platform_fee), 0), COUNT(*)
  INTO v_revenue, v_fees, v_order_count
  FROM public.orders
  WHERE restaurant_id = _restaurant_id
    AND status <> 'cancelled'
    AND created_at::date BETWEEN _start_date AND _end_date;

  SELECT COALESCE(SUM(amount), 0) INTO v_expenses
  FROM public.restaurant_expenses
  WHERE restaurant_id = _restaurant_id
    AND expense_date BETWEEN _start_date AND _end_date;

  SELECT COALESCE(jsonb_object_agg(category, total), '{}'::jsonb) INTO v_expense_breakdown
  FROM (
    SELECT category::text, SUM(amount) AS total
    FROM public.restaurant_expenses
    WHERE restaurant_id = _restaurant_id
      AND expense_date BETWEEN _start_date AND _end_date
    GROUP BY category
  ) q;

  SELECT COALESCE(jsonb_agg(row_to_json(d) ORDER BY d.day), '[]'::jsonb) INTO v_daily
  FROM (
    SELECT
      gs::date AS day,
      COALESCE((
        SELECT SUM(total) FROM public.orders
        WHERE restaurant_id = _restaurant_id
          AND status <> 'cancelled'
          AND created_at::date = gs::date
      ), 0) AS revenue,
      COALESCE((
        SELECT SUM(amount) FROM public.restaurant_expenses
        WHERE restaurant_id = _restaurant_id
          AND expense_date = gs::date
      ), 0) AS expense
    FROM generate_series(_start_date, _end_date, '1 day'::interval) gs
  ) d;

  RETURN jsonb_build_object(
    'revenue', v_revenue,
    'platform_fees', v_fees,
    'expenses', v_expenses,
    'gross_profit', v_revenue - v_fees,
    'net_profit', v_revenue - v_fees - v_expenses,
    'order_count', v_order_count,
    'expense_breakdown', v_expense_breakdown,
    'daily', v_daily
  );
END;
$$;


-- 4) Analytics RPC: peak hours heatmap
CREATE OR REPLACE FUNCTION public.get_peak_hours(
  _restaurant_id UUID,
  _days INTEGER DEFAULT 30
)
RETURNS TABLE (
  day_of_week INTEGER,
  hour_of_day INTEGER,
  order_count BIGINT,
  revenue NUMERIC
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    EXTRACT(DOW FROM created_at)::INTEGER AS day_of_week,
    EXTRACT(HOUR FROM created_at)::INTEGER AS hour_of_day,
    COUNT(*)::BIGINT AS order_count,
    COALESCE(SUM(total), 0) AS revenue
  FROM public.orders
  WHERE restaurant_id = _restaurant_id
    AND status <> 'cancelled'
    AND created_at >= now() - (_days || ' days')::interval
    AND owns_restaurant(_restaurant_id)
  GROUP BY day_of_week, hour_of_day
  ORDER BY day_of_week, hour_of_day;
$$;


-- 5) Add 2 new features to feature matrix (Pro+ tier)
INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES
  ('analytics_dashboard', 'Analytics Dashboard', 'Top items, dead stock, peak hours, P&L', false, true, true, true, 100),
  ('expense_tracker', 'Expense Tracker', 'Daily expenses + net profit calculation', false, true, true, true, 101)
ON CONFLICT (feature_key) DO UPDATE
  SET label = EXCLUDED.label, description = EXCLUDED.description, sort_order = EXCLUDED.sort_order;
