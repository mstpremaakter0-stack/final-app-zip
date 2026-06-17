CREATE OR REPLACE VIEW public.admin_restaurant_stats
WITH (security_invoker = true)
AS
SELECT
  r.id AS restaurant_id,
  COALESCE(o.orders_count, 0)::bigint AS orders_count,
  COALESCE(o.revenue, 0)::numeric AS revenue,
  COALESCE(m.menu_count, 0)::bigint AS menu_count
FROM public.restaurants r
LEFT JOIN (
  SELECT restaurant_id, COUNT(*) AS orders_count, SUM(total) AS revenue
  FROM public.orders
  GROUP BY restaurant_id
) o ON o.restaurant_id = r.id
LEFT JOIN (
  SELECT restaurant_id, COUNT(*) AS menu_count
  FROM public.menu_items
  GROUP BY restaurant_id
) m ON m.restaurant_id = r.id;

GRANT SELECT ON public.admin_restaurant_stats TO authenticated;