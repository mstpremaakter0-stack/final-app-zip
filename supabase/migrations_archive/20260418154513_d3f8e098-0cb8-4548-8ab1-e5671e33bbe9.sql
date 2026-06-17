-- Admin function: get full restaurant details (super admin only)
CREATE OR REPLACE FUNCTION public.admin_get_restaurant_details(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_restaurant jsonb;
  v_overview jsonb;
  v_recent_orders jsonb;
  v_customers jsonb;
  v_top_items jsonb;
  v_peak_hours jsonb;
  v_daily_revenue jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  -- Restaurant base info
  SELECT jsonb_build_object(
    'id', r.id, 'name', r.name, 'slug', r.slug, 'phone', r.phone,
    'address', r.address, 'logo_url', r.logo_url, 'tier', r.tier,
    'billing_mode', r.billing_mode, 'created_at', r.created_at,
    'bkash_number', r.bkash_number, 'nagad_number', r.nagad_number,
    'spin_enabled', r.spin_enabled, 'preorder_enabled', r.preorder_enabled,
    'owner_email', (SELECT email FROM auth.users WHERE id = r.owner_id),
    'owner_name', (SELECT full_name FROM public.profiles WHERE id = r.owner_id)
  ) INTO v_restaurant
  FROM public.restaurants r WHERE r.id = _restaurant_id;

  IF v_restaurant IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found');
  END IF;

  -- Overview: sales totals (all time, today, 7d, 30d)
  SELECT jsonb_build_object(
    'total_revenue', COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0),
    'total_orders', COUNT(*) FILTER (WHERE status <> 'cancelled'),
    'avg_order_value', COALESCE(ROUND(AVG(total) FILTER (WHERE status <> 'cancelled'), 2), 0),
    'today_revenue', COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled' AND created_at::date = CURRENT_DATE), 0),
    'today_orders', COUNT(*) FILTER (WHERE status <> 'cancelled' AND created_at::date = CURRENT_DATE),
    'week_revenue', COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled' AND created_at >= now() - interval '7 days'), 0),
    'week_orders', COUNT(*) FILTER (WHERE status <> 'cancelled' AND created_at >= now() - interval '7 days'),
    'month_revenue', COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled' AND created_at >= now() - interval '30 days'), 0),
    'month_orders', COUNT(*) FILTER (WHERE status <> 'cancelled' AND created_at >= now() - interval '30 days'),
    'platform_fees', COALESCE(SUM(platform_fee), 0)
  ) INTO v_overview
  FROM public.orders WHERE restaurant_id = _restaurant_id;

  -- Recent orders (last 50)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', o.id, 'customer_name', o.customer_name, 'customer_phone', o.customer_phone,
    'table_number', o.table_number, 'total', o.total, 'status', o.status,
    'order_type', o.order_type, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'created_at', o.created_at,
    'items_count', (SELECT COUNT(*) FROM public.order_items WHERE order_id = o.id)
  ) ORDER BY o.created_at DESC), '[]'::jsonb) INTO v_recent_orders
  FROM (
    SELECT * FROM public.orders WHERE restaurant_id = _restaurant_id
    ORDER BY created_at DESC LIMIT 50
  ) o;

  -- All customer phones with stats (orders + spin winners + pre-order customers)
  SELECT COALESCE(jsonb_agg(row_to_json(c) ORDER BY c.last_order_at DESC NULLS LAST), '[]'::jsonb)
  INTO v_customers
  FROM (
    SELECT
      phone,
      MAX(name) AS name,
      COUNT(*)::int AS order_count,
      SUM(total)::numeric AS total_spent,
      MAX(created_at) AS last_order_at,
      bool_or(is_spin_winner) AS spin_winner,
      bool_or(is_preorder) AS pre_ordered
    FROM (
      -- From orders with phone
      SELECT
        regexp_replace(o.customer_phone, '[^0-9]', '', 'g') AS phone,
        o.customer_name AS name,
        o.total,
        o.created_at,
        FALSE AS is_spin_winner,
        (o.order_type IN ('pre_order_dinein','pre_order_takeaway')) AS is_preorder
      FROM public.orders o
      WHERE o.restaurant_id = _restaurant_id
        AND o.customer_phone IS NOT NULL
        AND length(regexp_replace(o.customer_phone, '[^0-9]', '', 'g')) >= 10
        AND o.status <> 'cancelled'
      UNION ALL
      -- From spin winners
      SELECT
        sr.customer_phone AS phone,
        NULL AS name,
        0::numeric AS total,
        sr.created_at,
        TRUE AS is_spin_winner,
        FALSE AS is_preorder
      FROM public.spin_results sr
      WHERE sr.restaurant_id = _restaurant_id
        AND sr.customer_phone NOT LIKE 'anon%'
        AND length(sr.customer_phone) >= 10
    ) all_phones
    WHERE phone IS NOT NULL AND length(phone) >= 10
    GROUP BY phone
    ORDER BY MAX(created_at) DESC NULLS LAST
    LIMIT 200
  ) c;

  -- Top selling items (last 30 days)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'name', name, 'qty', total_qty, 'revenue', total_revenue
  ) ORDER BY total_qty DESC), '[]'::jsonb) INTO v_top_items
  FROM (
    SELECT oi.name,
      SUM(oi.quantity)::int AS total_qty,
      SUM(oi.quantity * oi.price)::numeric AS total_revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.restaurant_id = _restaurant_id
      AND o.status <> 'cancelled'
      AND o.created_at >= now() - interval '30 days'
    GROUP BY oi.name
    ORDER BY total_qty DESC LIMIT 10
  ) t;

  -- Peak hours (last 30 days)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'hour', hour_of_day, 'orders', order_count, 'revenue', revenue
  ) ORDER BY hour_of_day), '[]'::jsonb) INTO v_peak_hours
  FROM (
    SELECT EXTRACT(HOUR FROM created_at)::int AS hour_of_day,
      COUNT(*)::int AS order_count,
      SUM(total)::numeric AS revenue
    FROM public.orders
    WHERE restaurant_id = _restaurant_id
      AND status <> 'cancelled'
      AND created_at >= now() - interval '30 days'
    GROUP BY hour_of_day
  ) p;

  -- Daily revenue last 30 days
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', day, 'revenue', revenue, 'orders', orders
  ) ORDER BY day), '[]'::jsonb) INTO v_daily_revenue
  FROM (
    SELECT gs::date AS day,
      COALESCE((SELECT SUM(total) FROM public.orders
        WHERE restaurant_id = _restaurant_id AND status <> 'cancelled'
        AND created_at::date = gs::date), 0)::numeric AS revenue,
      COALESCE((SELECT COUNT(*) FROM public.orders
        WHERE restaurant_id = _restaurant_id AND status <> 'cancelled'
        AND created_at::date = gs::date), 0)::int AS orders
    FROM generate_series(CURRENT_DATE - interval '29 days', CURRENT_DATE, interval '1 day') gs
  ) d;

  RETURN jsonb_build_object(
    'success', true,
    'restaurant', v_restaurant,
    'overview', v_overview,
    'recent_orders', v_recent_orders,
    'customers', v_customers,
    'top_items', v_top_items,
    'peak_hours', v_peak_hours,
    'daily_revenue', v_daily_revenue
  );
END;
$function$;