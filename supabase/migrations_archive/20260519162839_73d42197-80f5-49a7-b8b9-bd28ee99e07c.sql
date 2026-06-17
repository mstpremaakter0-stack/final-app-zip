
-- Bump default concurrent orders per rider
ALTER TABLE public.platform_settings
  ALTER COLUMN rider_max_concurrent SET DEFAULT 4;

-- New: peak hour bonus paid to rider per order
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS peak_rider_bonus numeric(10,2) NOT NULL DEFAULT 20;

-- Demand heat-map: bucket recent orders by ~500m grid (0.005 deg)
CREATE OR REPLACE FUNCTION public.get_demand_zones(p_days int DEFAULT 7, p_restaurant_id uuid DEFAULT NULL)
RETURNS TABLE(
  lat_bucket numeric,
  lng_bucket numeric,
  order_count bigint,
  total_value numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    round((customer_lat::numeric / 0.005)) * 0.005 AS lat_bucket,
    round((customer_lng::numeric / 0.005)) * 0.005 AS lng_bucket,
    count(*) AS order_count,
    sum(total)::numeric AS total_value
  FROM public.online_orders
  WHERE customer_lat IS NOT NULL
    AND customer_lng IS NOT NULL
    AND created_at > now() - (p_days || ' days')::interval
    AND (p_restaurant_id IS NULL OR restaurant_id = p_restaurant_id)
    AND status <> 'cancelled'
  GROUP BY 1, 2
  ORDER BY order_count DESC
  LIMIT 200;
$$;

GRANT EXECUTE ON FUNCTION public.get_demand_zones(int, uuid) TO authenticated;
