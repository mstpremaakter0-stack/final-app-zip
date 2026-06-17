
-- =================== E5: GPS Jump / Fake GPS Detection ===================

CREATE TABLE IF NOT EXISTS public.rider_gps_anomalies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  prev_lat numeric(10,6),
  prev_lng numeric(10,6),
  new_lat numeric(10,6) NOT NULL,
  new_lng numeric(10,6) NOT NULL,
  distance_m numeric(12,2) NOT NULL,
  seconds_gap integer NOT NULL,
  speed_kmh numeric(10,2) NOT NULL,
  anomaly_type text NOT NULL DEFAULT 'gps_jump',
  reviewed boolean NOT NULL DEFAULT false,
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rider_gps_anomalies_rider ON public.rider_gps_anomalies(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rider_gps_anomalies_unreviewed ON public.rider_gps_anomalies(created_at DESC) WHERE reviewed IS FALSE;

ALTER TABLE public.rider_gps_anomalies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manages gps anomalies"
ON public.rider_gps_anomalies
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Trigger function: detect impossible speed
CREATE OR REPLACE FUNCTION public.detect_rider_gps_jump()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dist_m numeric;
  v_secs integer;
  v_speed numeric;
BEGIN
  -- only run when lat/lng actually change
  IF NEW.current_lat IS NULL OR NEW.current_lng IS NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.current_lat IS NULL OR OLD.current_lng IS NULL OR OLD.location_updated_at IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.current_lat = OLD.current_lat AND NEW.current_lng = OLD.current_lng THEN
    RETURN NEW;
  END IF;

  -- haversine (meters)
  v_dist_m := 2 * 6371000 * asin(
    sqrt(
      power(sin(radians((NEW.current_lat - OLD.current_lat) / 2)), 2) +
      cos(radians(OLD.current_lat)) * cos(radians(NEW.current_lat)) *
      power(sin(radians((NEW.current_lng - OLD.current_lng) / 2)), 2)
    )
  );

  v_secs := GREATEST(1, EXTRACT(EPOCH FROM (COALESCE(NEW.location_updated_at, now()) - OLD.location_updated_at))::int);
  v_speed := (v_dist_m / v_secs) * 3.6;  -- km/h

  -- Flag if >120 km/h sustained over >500m in <5min
  IF v_speed > 120 AND v_dist_m > 500 AND v_secs < 300 THEN
    INSERT INTO public.rider_gps_anomalies(
      rider_id, prev_lat, prev_lng, new_lat, new_lng,
      distance_m, seconds_gap, speed_kmh, anomaly_type
    ) VALUES (
      NEW.id, OLD.current_lat, OLD.current_lng, NEW.current_lat, NEW.current_lng,
      v_dist_m, v_secs, v_speed, 'gps_jump'
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_detect_rider_gps_jump ON public.riders;
CREATE TRIGGER trg_detect_rider_gps_jump
AFTER UPDATE OF current_lat, current_lng ON public.riders
FOR EACH ROW
EXECUTE FUNCTION public.detect_rider_gps_jump();
