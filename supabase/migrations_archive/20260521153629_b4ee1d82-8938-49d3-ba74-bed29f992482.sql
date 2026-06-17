CREATE OR REPLACE FUNCTION public.get_rider_demand_zones(p_minutes int DEFAULT 60)
RETURNS TABLE (lat numeric, lng numeric, n int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.riders WHERE user_id = auth.uid()) THEN
    RAISE EXCEPTION 'not a rider';
  END IF;

  RETURN QUERY
  SELECT
    (round(o.customer_lat::numeric * 200) / 200)::numeric AS lat,
    (round(o.customer_lng::numeric * 200) / 200)::numeric AS lng,
    count(*)::int AS n
  FROM public.online_orders o
  WHERE o.created_at > now() - (p_minutes || ' minutes')::interval
    AND o.customer_lat IS NOT NULL
    AND o.customer_lng IS NOT NULL
    AND o.status NOT IN ('cancelled','rejected')
  GROUP BY 1, 2;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_rider_demand_zones(int) TO authenticated;