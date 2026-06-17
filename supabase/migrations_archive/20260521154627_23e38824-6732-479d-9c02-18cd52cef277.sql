
CREATE OR REPLACE FUNCTION public.get_rider_demand_areas(p_minutes int DEFAULT 30)
RETURNS TABLE (
  restaurant_id uuid,
  restaurant_name text,
  address text,
  latitude numeric,
  longitude numeric,
  order_count int,
  nearby_riders int,
  gap int
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.riders WHERE user_id = auth.uid())
     AND NOT public.has_role(auth.uid(), 'admin'::app_role)
     AND NOT public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  RETURN QUERY
  WITH busy AS (
    SELECT o.restaurant_id, count(*)::int AS orders
    FROM public.online_orders o
    WHERE o.created_at > now() - (p_minutes || ' minutes')::interval
      AND o.status NOT IN ('cancelled','rejected','delivered')
    GROUP BY o.restaurant_id
  )
  SELECT
    r.id,
    r.name,
    r.address,
    r.latitude::numeric,
    r.longitude::numeric,
    b.orders,
    (
      SELECT count(*)::int FROM public.riders rd
      WHERE rd.is_online = true
        AND rd.current_lat IS NOT NULL AND rd.current_lng IS NOT NULL
        AND r.latitude IS NOT NULL AND r.longitude IS NOT NULL
        AND (
          6371 * acos(
            LEAST(1.0, GREATEST(-1.0,
              cos(radians(r.latitude::float8)) * cos(radians(rd.current_lat::float8)) *
              cos(radians(rd.current_lng::float8) - radians(r.longitude::float8)) +
              sin(radians(r.latitude::float8)) * sin(radians(rd.current_lat::float8))
            ))
          )
        ) <= 3.0
    ) AS nearby_riders,
    0 AS gap
  FROM busy b
  JOIN public.restaurants r ON r.id = b.restaurant_id
  WHERE r.latitude IS NOT NULL AND r.longitude IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_rider_demand_areas(int) TO authenticated;
