
DROP FUNCTION IF EXISTS public.find_nearest_available_rider(uuid);

CREATE FUNCTION public.find_nearest_available_rider(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, dist numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_lat numeric;
  r_lng numeric;
BEGIN
  SELECT latitude, longitude INTO r_lat, r_lng FROM public.restaurants WHERE id = p_restaurant_id;
  IF r_lat IS NULL OR r_lng IS NULL THEN RETURN; END IF;
  RETURN QUERY
  SELECT r.id,
    (6371 * acos(
      cos(radians(r_lat)) * cos(radians(r.current_lat)) *
      cos(radians(r.current_lng) - radians(r_lng)) +
      sin(radians(r_lat)) * sin(radians(r.current_lat))
    ))::numeric AS dist
  FROM public.riders r
  WHERE r.is_online IS TRUE
    AND r.is_active IS TRUE
    AND r.verification_status = 'approved'
    AND r.current_lat IS NOT NULL
    AND r.current_lng IS NOT NULL
    AND COALESCE(r.location_updated_at, r.last_ping_at) > now() - interval '5 minutes'
    AND (r.last_delivered_at IS NULL OR r.last_delivered_at < now() - interval '15 minutes')
  ORDER BY dist ASC
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_rider_location_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.current_lat IS DISTINCT FROM OLD.current_lat)
     OR (NEW.current_lng IS DISTINCT FROM OLD.current_lng) THEN
    NEW.location_updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_rider_loc ON public.riders;
CREATE TRIGGER trg_sync_rider_loc
  BEFORE UPDATE ON public.riders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_rider_location_updated_at();

UPDATE public.riders
  SET location_updated_at = COALESCE(last_ping_at, now())
  WHERE is_online = true AND location_updated_at IS NULL AND current_lat IS NOT NULL;
