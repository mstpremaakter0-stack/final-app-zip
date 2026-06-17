CREATE OR REPLACE FUNCTION public.get_restaurant_public_stats(p_restaurant_id uuid)
RETURNS TABLE (
  rating numeric,
  review_count integer,
  monthly_sales integer,
  avg_delivery_min integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(ROUND(AVG(cr.rating)::numeric, 1), 0)::numeric AS rating,
    COALESCE(COUNT(cr.id), 0)::integer AS review_count,
    (
      SELECT COUNT(*)::integer FROM online_orders oo
      WHERE oo.restaurant_id = p_restaurant_id
        AND oo.created_at >= (now() - interval '30 days')
        AND oo.status NOT IN ('cancelled','pending')
    ) AS monthly_sales,
    (
      SELECT COALESCE(
        ROUND(AVG(EXTRACT(EPOCH FROM (oo.delivered_at - oo.created_at))/60.0))::integer,
        0
      )
      FROM online_orders oo
      WHERE oo.restaurant_id = p_restaurant_id
        AND oo.delivered_at IS NOT NULL
        AND oo.created_at >= (now() - interval '60 days')
    ) AS avg_delivery_min
  FROM customer_reviews cr
  WHERE cr.restaurant_id = p_restaurant_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_restaurant_public_stats(uuid) TO anon, authenticated;