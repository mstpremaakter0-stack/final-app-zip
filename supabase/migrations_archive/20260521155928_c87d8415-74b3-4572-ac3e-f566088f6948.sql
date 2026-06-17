DROP FUNCTION IF EXISTS public.get_rider_demand_areas(int);

CREATE FUNCTION public.get_rider_demand_areas(p_minutes int DEFAULT 30)
RETURNS TABLE (
  restaurant_id uuid,
  restaurant_name text,
  area_name text,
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
    WHERE o.status::text IN ('pending','confirmed','preparing','ready','picked_up','on_the_way')
      AND o.restaurant_id IS NOT NULL
    GROUP BY o.restaurant_id
  ), scored AS (
    SELECT
      r.id AS restaurant_id,
      r.name AS restaurant_name,
      COALESCE(NULLIF(split_part(COALESCE(r.address, ''), ',', 1), ''), r.name) AS area_name,
      r.address,
      r.latitude::numeric AS latitude,
      r.longitude::numeric AS longitude,
      b.orders AS order_count,
      (
        SELECT count(*)::int
        FROM public.riders rd
        WHERE rd.is_online = true
          AND rd.is_active = true
          AND rd.current_lat IS NOT NULL
          AND rd.current_lng IS NOT NULL
          AND (rd.location_updated_at IS NULL OR rd.location_updated_at > now() - interval '15 minutes')
          AND r.latitude IS NOT NULL
          AND r.longitude IS NOT NULL
          AND (
            6371 * acos(
              LEAST(1.0, GREATEST(-1.0,
                cos(radians(r.latitude::float8)) * cos(radians(rd.current_lat::float8)) *
                cos(radians(rd.current_lng::float8) - radians(r.longitude::float8)) +
                sin(radians(r.latitude::float8)) * sin(radians(rd.current_lat::float8))
              ))
            )
          ) <= 3.0
      ) AS nearby_riders
    FROM busy b
    JOIN public.restaurants r ON r.id = b.restaurant_id
    WHERE r.latitude IS NOT NULL
      AND r.longitude IS NOT NULL
  )
  SELECT
    s.restaurant_id,
    s.restaurant_name,
    s.area_name,
    s.address,
    s.latitude,
    s.longitude,
    s.order_count,
    s.nearby_riders,
    (s.order_count - s.nearby_riders)::int AS gap
  FROM scored s
  WHERE s.order_count > s.nearby_riders
  ORDER BY (s.order_count - s.nearby_riders) DESC, s.order_count DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_rider_demand_areas(int) TO authenticated;