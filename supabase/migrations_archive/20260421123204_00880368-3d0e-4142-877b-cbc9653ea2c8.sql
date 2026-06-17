CREATE OR REPLACE FUNCTION public.admin_list_restaurant_customers(_restaurant_id uuid)
 RETURNS TABLE(phone text, customer_name text, sources text[], total_orders bigint, total_spent numeric, last_seen timestamp with time zone, first_seen timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  WITH unified AS (
    SELECT o.customer_phone AS p, o.customer_name AS n,
           'order'::text AS source, o.total::numeric AS amount, o.created_at AS ts
    FROM orders o
    WHERE o.restaurant_id = _restaurant_id AND o.customer_phone IS NOT NULL AND length(o.customer_phone) >= 6
    UNION ALL
    SELECT o.loyalty_phone, o.customer_name,
           'loyalty'::text, 0::numeric, o.created_at
    FROM orders o
    WHERE o.restaurant_id = _restaurant_id AND o.loyalty_phone IS NOT NULL AND length(o.loyalty_phone) >= 6
    UNION ALL
    SELECT ps.customer_phone, ps.customer_name,
           'pos'::text, ps.total::numeric, ps.created_at
    FROM pos_sales ps
    WHERE ps.restaurant_id = _restaurant_id AND ps.customer_phone IS NOT NULL AND length(ps.customer_phone) >= 6
    UNION ALL
    SELECT sr.customer_phone, NULL::text,
           'spin'::text, 0::numeric, sr.created_at
    FROM spin_results sr
    WHERE sr.restaurant_id = _restaurant_id AND sr.customer_phone IS NOT NULL AND length(sr.customer_phone) >= 6
    UNION ALL
    SELECT r.customer_phone, r.customer_name,
           'reservation'::text, 0::numeric, r.created_at
    FROM reservations r
    WHERE r.restaurant_id = _restaurant_id AND r.customer_phone IS NOT NULL AND length(r.customer_phone) >= 6
    UNION ALL
    SELECT cm.customer_phone, NULL::text,
           'membership'::text, 0::numeric, cm.created_at
    FROM customer_memberships cm
    WHERE cm.restaurant_id = _restaurant_id AND cm.customer_phone IS NOT NULL AND length(cm.customer_phone) >= 6
    UNION ALL
    SELECT bg.customer_phone, bg.customer_name,
           'birthday'::text, 0::numeric, bg.created_at
    FROM birthday_greetings_sent bg
    WHERE bg.restaurant_id = _restaurant_id AND bg.customer_phone IS NOT NULL AND length(bg.customer_phone) >= 6
    UNION ALL
    SELECT cp.phone, cp.name,
           'profile'::text, 0::numeric, cp.last_seen_at
    FROM customer_profiles cp
    WHERE cp.restaurant_id = _restaurant_id AND cp.phone IS NOT NULL AND length(cp.phone) >= 6
  ),
  norm AS (
    SELECT regexp_replace(u.p, '\D', '', 'g') AS nphone,
           u.n AS nname, u.source, u.amount, u.ts
    FROM unified u
    WHERE length(regexp_replace(u.p, '\D', '', 'g')) >= 6
  )
  SELECT
    n.nphone,
    (array_agg(n.nname) FILTER (WHERE n.nname IS NOT NULL AND n.nname <> ''))[1],
    array_agg(DISTINCT n.source),
    COUNT(*) FILTER (WHERE n.source IN ('order','pos')),
    COALESCE(SUM(n.amount) FILTER (WHERE n.source IN ('order','pos')), 0),
    MAX(n.ts),
    MIN(n.ts)
  FROM norm n
  GROUP BY n.nphone
  ORDER BY MAX(n.ts) DESC;
END;
$function$;