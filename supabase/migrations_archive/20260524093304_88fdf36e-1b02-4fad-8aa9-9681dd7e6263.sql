-- =====================================================
-- Admin analytics aggregation RPCs
-- All SECURITY DEFINER + admin check (no data exposure)
-- =====================================================

-- Helper: ensure caller is admin
CREATE OR REPLACE FUNCTION public._assert_admin()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden: admin role required';
  END IF;
END;
$$;

-- 1. Daily orders trend (replaces AdminBusinessAnalytics .limit(5000))
CREATE OR REPLACE FUNCTION public.admin_daily_orders_trend(days_back integer DEFAULT 14)
RETURNS TABLE(day date, orders bigint, gmv numeric, delivered bigint, cancelled bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    (created_at AT TIME ZONE 'Asia/Dhaka')::date AS day,
    count(*)::bigint AS orders,
    COALESCE(sum(CASE WHEN status = 'delivered' THEN total ELSE 0 END), 0)::numeric AS gmv,
    count(*) FILTER (WHERE status = 'delivered')::bigint AS delivered,
    count(*) FILTER (WHERE status = 'cancelled')::bigint AS cancelled
  FROM online_orders
  WHERE created_at >= now() - (days_back || ' days')::interval
  GROUP BY 1
  ORDER BY 1;
END;
$$;

-- 2. Top customers by spend (replaces TopCustomersCard .limit(5000))
CREATE OR REPLACE FUNCTION public.admin_top_customers(days_back integer DEFAULT 30, limit_n integer DEFAULT 10)
RETURNS TABLE(phone text, name text, orders bigint, spend numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    customer_phone AS phone,
    max(customer_name) AS name,
    count(*)::bigint AS orders,
    sum(total)::numeric AS spend
  FROM online_orders
  WHERE status = 'delivered'
    AND created_at >= now() - (days_back || ' days')::interval
    AND customer_phone IS NOT NULL
  GROUP BY customer_phone
  ORDER BY spend DESC NULLS LAST
  LIMIT limit_n;
END;
$$;

-- 3. Rider stats summary (replaces useRiderStats 3x .limit(5000)/(2000))
CREATE OR REPLACE FUNCTION public.admin_rider_stats_summary()
RETURNS TABLE(
  rider_id uuid,
  acceptance_pct integer,
  today_deliveries integer,
  current_load integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_start timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') AT TIME ZONE 'Asia/Dhaka';
  v_seven_days_ago timestamptz := now() - interval '7 days';
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  WITH acc AS (
    SELECT
      r.rider_id,
      ROUND(100.0 * count(*) FILTER (WHERE r.status = 'accepted')
            / NULLIF(count(*) FILTER (WHERE r.status IN ('accepted','rejected','expired')), 0))::int AS pct
    FROM rider_order_requests r
    WHERE r.sent_at >= v_seven_days_ago
    GROUP BY r.rider_id
  ),
  today AS (
    SELECT o.rider_id, count(*)::int AS cnt
    FROM online_orders o
    WHERE o.status = 'delivered'
      AND o.created_at >= v_today_start
      AND o.rider_id IS NOT NULL
    GROUP BY o.rider_id
  ),
  load AS (
    SELECT o.rider_id, count(*)::int AS cnt
    FROM online_orders o
    WHERE o.status IN ('ready', 'picked_up', 'on_the_way')
      AND o.rider_id IS NOT NULL
    GROUP BY o.rider_id
  )
  SELECT
    COALESCE(a.rider_id, t.rider_id, l.rider_id) AS rider_id,
    a.pct AS acceptance_pct,
    COALESCE(t.cnt, 0) AS today_deliveries,
    COALESCE(l.cnt, 0) AS current_load
  FROM acc a
  FULL OUTER JOIN today t ON t.rider_id = a.rider_id
  FULL OUTER JOIN load l ON l.rider_id = COALESCE(a.rider_id, t.rider_id);
END;
$$;

-- 4. Pixel event summary per restaurant (replaces AdminPixelAnalytics .limit(5000))
CREATE OR REPLACE FUNCTION public.admin_pixel_event_summary(days_back integer DEFAULT 7)
RETURNS TABLE(
  restaurant_id uuid,
  total bigint,
  purchases bigint,
  revenue numeric,
  failed bigint,
  last_at timestamptz,
  last_success_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    e.restaurant_id,
    count(*)::bigint AS total,
    count(*) FILTER (WHERE e.event_name IN ('Purchase','purchase'))::bigint AS purchases,
    COALESCE(sum(e.value_bdt) FILTER (WHERE e.event_name IN ('Purchase','purchase')), 0)::numeric AS revenue,
    count(*) FILTER (WHERE e.status IS NOT NULL AND e.status <> 'success')::bigint AS failed,
    max(e.fired_at) AS last_at,
    max(e.fired_at) FILTER (WHERE e.status = 'success') AS last_success_at
  FROM pixel_events_log e
  WHERE e.fired_at >= now() - (days_back || ' days')::interval
  GROUP BY e.restaurant_id;
END;
$$;

-- 5. Finance summary (replaces useFinanceReport .limit(5000))
CREATE OR REPLACE FUNCTION public.admin_finance_summary(from_ts timestamptz, to_ts timestamptz)
RETURNS TABLE(
  payment_method text,
  status text,
  order_count bigint,
  gross_total numeric,
  delivery_fees numeric,
  platform_fees numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    COALESCE(o.payment_method, 'unknown')::text AS payment_method,
    o.status::text AS status,
    count(*)::bigint AS order_count,
    COALESCE(sum(o.total), 0)::numeric AS gross_total,
    COALESCE(sum(o.delivery_fee), 0)::numeric AS delivery_fees,
    COALESCE(sum(o.platform_fee), 0)::numeric AS platform_fees
  FROM online_orders o
  WHERE o.created_at >= from_ts AND o.created_at <= to_ts
  GROUP BY 1, 2;
END;
$$;

-- 6. Rider report aggregated (replaces useRiderReport .limit(5000))
CREATE OR REPLACE FUNCTION public.admin_rider_report(from_ts timestamptz, to_ts timestamptz)
RETURNS TABLE(
  rider_id uuid,
  total_assignments bigint,
  delivered bigint,
  cancelled bigint,
  payout numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    o.rider_id,
    count(*)::bigint AS total_assignments,
    count(*) FILTER (WHERE o.status = 'delivered')::bigint AS delivered,
    count(*) FILTER (WHERE o.status = 'cancelled')::bigint AS cancelled,
    COALESCE(sum(o.delivery_fee) FILTER (WHERE o.status = 'delivered'), 0)::numeric AS payout
  FROM online_orders o
  WHERE o.rider_id IS NOT NULL
    AND o.created_at >= from_ts AND o.created_at <= to_ts
  GROUP BY o.rider_id
  ORDER BY delivered DESC;
END;
$$;

-- 7. Customer location pings clustered (replaces useCustomerLocationPings .limit(2000))
CREATE OR REPLACE FUNCTION public.admin_customer_pings_clustered(
  p_restaurant_id uuid,
  days_back integer DEFAULT 30,
  precision_digits integer DEFAULT 3
)
RETURNS TABLE(lat numeric, lng numeric, ping_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public._assert_admin();
  RETURN QUERY
  SELECT
    ROUND(latitude::numeric, precision_digits) AS lat,
    ROUND(longitude::numeric, precision_digits) AS lng,
    count(*)::bigint AS ping_count
  FROM customer_location_pings
  WHERE restaurant_id = p_restaurant_id
    AND created_at >= now() - (days_back || ' days')::interval
  GROUP BY 1, 2
  ORDER BY 3 DESC;
END;
$$;

-- Grant execute to authenticated (admin check inside)
GRANT EXECUTE ON FUNCTION public.admin_daily_orders_trend(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_top_customers(integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rider_stats_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_pixel_event_summary(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_finance_summary(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_rider_report(timestamptz, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_customer_pings_clustered(uuid, integer, integer) TO authenticated;