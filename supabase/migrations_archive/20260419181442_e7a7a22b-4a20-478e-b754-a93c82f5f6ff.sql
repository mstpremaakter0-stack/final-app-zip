-- Super-admin only: unified customer phone directory across all sources per restaurant
CREATE OR REPLACE FUNCTION public.admin_list_restaurant_customers(_restaurant_id uuid)
RETURNS TABLE (
  phone text,
  customer_name text,
  sources text[],
  total_orders bigint,
  total_spent numeric,
  last_seen timestamptz,
  first_seen timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  WITH unified AS (
    -- Orders (QR / dine-in / pickup)
    SELECT o.customer_phone AS phone, o.customer_name AS name,
           'order'::text AS source, o.total::numeric AS amount, o.created_at
    FROM orders o
    WHERE o.restaurant_id = _restaurant_id AND o.customer_phone IS NOT NULL AND length(o.customer_phone) >= 6
    UNION ALL
    -- Loyalty phone on orders (separate column)
    SELECT o.loyalty_phone AS phone, o.customer_name AS name,
           'loyalty'::text, 0::numeric, o.created_at
    FROM orders o
    WHERE o.restaurant_id = _restaurant_id AND o.loyalty_phone IS NOT NULL AND length(o.loyalty_phone) >= 6
    UNION ALL
    -- POS sales
    SELECT ps.customer_phone, ps.customer_name,
           'pos'::text, ps.total::numeric, ps.created_at
    FROM pos_sales ps
    WHERE ps.restaurant_id = _restaurant_id AND ps.customer_phone IS NOT NULL AND length(ps.customer_phone) >= 6
    UNION ALL
    -- Spin winners
    SELECT sr.customer_phone, NULL::text,
           'spin'::text, 0::numeric, sr.created_at
    FROM spin_results sr
    WHERE sr.restaurant_id = _restaurant_id AND sr.customer_phone IS NOT NULL AND length(sr.customer_phone) >= 6
    UNION ALL
    -- Reservations
    SELECT r.customer_phone, r.customer_name,
           'reservation'::text, 0::numeric, r.created_at
    FROM reservations r
    WHERE r.restaurant_id = _restaurant_id AND r.customer_phone IS NOT NULL AND length(r.customer_phone) >= 6
    UNION ALL
    -- Memberships
    SELECT cm.customer_phone, NULL::text,
           'membership'::text, 0::numeric, cm.created_at
    FROM customer_memberships cm
    WHERE cm.restaurant_id = _restaurant_id AND cm.customer_phone IS NOT NULL AND length(cm.customer_phone) >= 6
    UNION ALL
    -- Birthday greetings
    SELECT bg.customer_phone, bg.customer_name,
           'birthday'::text, 0::numeric, bg.created_at
    FROM birthday_greetings_sent bg
    WHERE bg.restaurant_id = _restaurant_id AND bg.customer_phone IS NOT NULL AND length(bg.customer_phone) >= 6
    UNION ALL
    -- Customer profiles (device-based with phone)
    SELECT cp.phone, cp.name,
           'profile'::text, 0::numeric, cp.last_seen_at
    FROM customer_profiles cp
    WHERE cp.restaurant_id = _restaurant_id AND cp.phone IS NOT NULL AND length(cp.phone) >= 6
  ),
  norm AS (
    SELECT regexp_replace(phone, '\D', '', 'g') AS nphone,
           name, source, amount, created_at
    FROM unified
    WHERE length(regexp_replace(phone, '\D', '', 'g')) >= 6
  )
  SELECT
    n.nphone AS phone,
    (array_agg(n.name) FILTER (WHERE n.name IS NOT NULL AND n.name <> ''))[1] AS customer_name,
    array_agg(DISTINCT n.source) AS sources,
    COUNT(*) FILTER (WHERE n.source IN ('order','pos')) AS total_orders,
    COALESCE(SUM(n.amount) FILTER (WHERE n.source IN ('order','pos')), 0) AS total_spent,
    MAX(n.created_at) AS last_seen,
    MIN(n.created_at) AS first_seen
  FROM norm n
  GROUP BY n.nphone
  ORDER BY MAX(n.created_at) DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_restaurant_customers(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_restaurant_customers(uuid) TO authenticated;