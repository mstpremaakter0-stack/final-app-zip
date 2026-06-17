CREATE OR REPLACE FUNCTION public.find_nearest_available_rider(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, dist numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_lat numeric;
  r_lng numeric;
BEGIN
  SELECT latitude, longitude INTO r_lat, r_lng
  FROM public.restaurants
  WHERE id = p_restaurant_id;

  IF r_lat IS NULL OR r_lng IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT r.id,
    (6371 * acos(least(1, greatest(-1,
      cos(radians(r_lat)) * cos(radians(r.current_lat)) *
      cos(radians(r.current_lng) - radians(r_lng)) +
      sin(radians(r_lat)) * sin(radians(r.current_lat))
    ))))::numeric AS dist
  FROM public.riders r
  WHERE r.is_online IS TRUE
    AND r.is_active IS TRUE
    AND r.verification_status = 'approved'
    AND r.current_lat IS NOT NULL
    AND r.current_lng IS NOT NULL
    AND COALESCE(r.location_updated_at, r.last_ping_at, now()) > now() - interval '5 minutes'
  ORDER BY dist ASC
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_nearest_available_rider(uuid) TO authenticated;