
DROP FUNCTION IF EXISTS public.get_personalized_recommendations(text, int);
CREATE OR REPLACE FUNCTION public.get_personalized_recommendations(
  _customer_phone text, _limit int DEFAULT 12
)
RETURNS TABLE(
  menu_item_id uuid, restaurant_id uuid, item_name text, restaurant_name text,
  slug text, price numeric, image text, score numeric, reason text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH my_items AS (
    SELECT DISTINCT (i.value->>'menu_item_id')::uuid AS mid
    FROM online_orders o
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) i
    WHERE o.customer_phone = _customer_phone AND o.status = 'delivered'
      AND (i.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
  ),
  similar_customers AS (
    SELECT DISTINCT o2.customer_phone
    FROM online_orders o2
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o2.items, '[]'::jsonb)) i2
    WHERE o2.status = 'delivered' AND o2.customer_phone <> _customer_phone
      AND (i2.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
      AND (i2.value->>'menu_item_id')::uuid IN (SELECT mid FROM my_items)
    LIMIT 200
  ),
  candidate_items AS (
    SELECT (i.value->>'menu_item_id')::uuid AS mid, COUNT(*) AS hits
    FROM online_orders o3
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o3.items, '[]'::jsonb)) i
    WHERE o3.customer_phone IN (SELECT customer_phone FROM similar_customers)
      AND o3.status = 'delivered'
      AND (i.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
      AND (i.value->>'menu_item_id')::uuid NOT IN (SELECT mid FROM my_items)
    GROUP BY 1 ORDER BY hits DESC LIMIT _limit * 3
  )
  SELECT m.id, m.restaurant_id, m.name, r.name, r.slug,
    COALESCE(m.online_price, m.price)::numeric,
    COALESCE(m.online_image, m.image),
    ci.hits::numeric, 'People like you also ordered'::text
  FROM candidate_items ci
  JOIN menu_items m ON m.id = ci.mid
  JOIN restaurants r ON r.id = m.restaurant_id
  WHERE m.is_available = true AND NOT m.auto_hidden
    AND COALESCE(m.is_online_enabled, false) = true
    AND r.online_enabled = true AND r.is_suspended = false
    AND m.id NOT IN (SELECT unnest(COALESCE((SELECT skipped_items FROM customer_preferences WHERE customer_phone = _customer_phone), '{}'::uuid[])))
  ORDER BY ci.hits DESC LIMIT _limit;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_personalized_recommendations(text, int) TO anon, authenticated;
