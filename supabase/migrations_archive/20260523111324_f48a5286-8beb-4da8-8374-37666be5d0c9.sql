
DROP VIEW IF EXISTS public.riders_public;

CREATE OR REPLACE FUNCTION public.list_public_riders(_limit int DEFAULT 100)
RETURNS TABLE (
  id uuid, name text, vehicle_type text, rating numeric,
  total_ratings integer, total_deliveries integer,
  is_online boolean, tier text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id, name, vehicle_type, rating, total_ratings, total_deliveries, is_online, tier
  FROM public.riders
  WHERE is_active = true AND verification_status = 'approved'
  ORDER BY rating DESC NULLS LAST, total_deliveries DESC
  LIMIT GREATEST(LEAST(_limit, 500), 1);
$$;
REVOKE ALL ON FUNCTION public.list_public_riders(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_riders(int) TO anon, authenticated;
