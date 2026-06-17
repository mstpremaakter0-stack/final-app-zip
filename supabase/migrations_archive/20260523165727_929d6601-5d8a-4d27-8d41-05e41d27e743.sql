
CREATE OR REPLACE FUNCTION public.trending_items(_limit integer DEFAULT 10)
RETURNS TABLE(
  menu_item_id uuid, item_name text, restaurant_id uuid, restaurant_name text,
  slug text, price numeric, image text, order_count bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH ord AS (
    SELECT (it->>'menu_item_id')::uuid AS mid,
           SUM(COALESCE((it->>'qty')::int, 1))::bigint AS qty
    FROM public.online_orders o
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items,'[]'::jsonb)) AS it
    WHERE o.status <> 'cancelled'
      AND o.created_at > now() - interval '7 days'
      AND it ? 'menu_item_id'
      AND (it->>'menu_item_id') ~ '^[0-9a-fA-F-]{36}$'
    GROUP BY (it->>'menu_item_id')::uuid
  )
  SELECT m.id, m.name, m.restaurant_id, r.name, r.slug,
         COALESCE(m.online_price, m.price), COALESCE(m.online_image, m.image),
         ord.qty
  FROM ord
  JOIN public.menu_items m ON m.id = ord.mid
  JOIN public.restaurants r ON r.id = m.restaurant_id
  WHERE m.is_available = true
    AND COALESCE(m.is_online_enabled, false) = true
    AND COALESCE(r.online_enabled, false) = true
  ORDER BY ord.qty DESC
  LIMIT GREATEST(1, COALESCE(_limit, 10));
$$;
