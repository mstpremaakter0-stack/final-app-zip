-- ============================================================
-- E3.1 — Smart batching candidate finder
-- Returns a rider already actively handling another order at the
-- SAME restaurant who has spare capacity.
-- ============================================================
CREATE OR REPLACE FUNCTION public.find_batch_candidate_rider(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, active_count int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT r.id AS rider_id,
         COUNT(o.id)::int AS active_count
  FROM public.riders r
  JOIN public.online_orders o
    ON o.rider_id = r.id
   AND o.restaurant_id = p_restaurant_id
   AND o.status IN ('confirmed','preparing','ready','picked_up','on_the_way')
  WHERE r.is_online IS TRUE
    AND r.is_active IS TRUE
    AND r.verification_status = 'approved'
    AND COALESCE(r.wallet_balance,0) >= 0
  GROUP BY r.id, r.max_concurrent
  HAVING COUNT(o.id) < r.max_concurrent
  ORDER BY COUNT(o.id) ASC  -- prefer rider with fewest active so we balance
  LIMIT 1;
END;
$$;

-- ============================================================
-- E3.2 — Updated dispatch entry point: try batch first, then nearest
-- ============================================================
CREATE OR REPLACE FUNCTION public.find_best_rider_for_order(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, dist numeric, reason text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch_rider uuid;
BEGIN
  -- 1. Try batch candidate (same-restaurant active rider with capacity)
  SELECT b.rider_id INTO v_batch_rider
  FROM public.find_batch_candidate_rider(p_restaurant_id) b
  LIMIT 1;

  IF v_batch_rider IS NOT NULL THEN
    RETURN QUERY SELECT v_batch_rider, 0::numeric, 'batch'::text;
    RETURN;
  END IF;

  -- 2. Fall back to nearest available
  RETURN QUERY
  SELECT n.rider_id, n.dist, 'nearest'::text
  FROM public.find_nearest_available_rider(p_restaurant_id) n;
END;
$$;

-- ============================================================
-- E3.3 — Route order: next stop for a rider
-- Returns ordered list of stops: each active order produces 1 or 2 stops
-- (pickup if not yet picked, dropoff after).
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_rider_route_order(p_rider_user_id uuid)
RETURNS TABLE(
  order_id uuid,
  order_code text,
  stop_type text,           -- 'pickup' | 'dropoff'
  stop_label text,
  stop_lat numeric,
  stop_lng numeric,
  dist_km numeric,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rider_id uuid;
  v_rlat numeric;
  v_rlng numeric;
BEGIN
  SELECT id, current_lat, current_lng INTO v_rider_id, v_rlat, v_rlng
  FROM public.riders WHERE user_id = p_rider_user_id;
  IF v_rider_id IS NULL THEN RETURN; END IF;

  RETURN QUERY
  WITH stops AS (
    -- Pickup stops (when not yet picked up)
    SELECT o.id AS order_id,
           o.order_code,
           'pickup'::text AS stop_type,
           COALESCE(r.name, 'Restaurant') AS stop_label,
           r.latitude AS stop_lat,
           r.longitude AS stop_lng,
           o.status::text AS status
    FROM public.online_orders o
    JOIN public.restaurants r ON r.id = o.restaurant_id
    WHERE o.rider_id = v_rider_id
      AND o.status IN ('confirmed','preparing','ready')
      AND r.latitude IS NOT NULL AND r.longitude IS NOT NULL

    UNION ALL

    -- Dropoff stops (after pickup, before delivery)
    SELECT o.id, o.order_code, 'dropoff'::text,
           COALESCE(o.customer_name, 'Customer'),
           o.customer_lat, o.customer_lng,
           o.status::text
    FROM public.online_orders o
    WHERE o.rider_id = v_rider_id
      AND o.status IN ('picked_up','on_the_way')
      AND o.customer_lat IS NOT NULL AND o.customer_lng IS NOT NULL
  )
  SELECT s.order_id, s.order_code, s.stop_type, s.stop_label, s.stop_lat, s.stop_lng,
         CASE WHEN v_rlat IS NULL OR v_rlng IS NULL THEN NULL
              ELSE (6371 * acos(least(1, greatest(-1,
                cos(radians(v_rlat)) * cos(radians(s.stop_lat)) *
                cos(radians(s.stop_lng) - radians(v_rlng)) +
                sin(radians(v_rlat)) * sin(radians(s.stop_lat))
              ))))::numeric
         END AS dist_km,
         s.status
  FROM stops s
  ORDER BY
    -- Pickup stops first (so rider picks up before delivering)
    CASE s.stop_type WHEN 'pickup' THEN 0 ELSE 1 END,
    -- Then by distance from current rider location
    CASE WHEN v_rlat IS NULL THEN 0 ELSE
      (6371 * acos(least(1, greatest(-1,
        cos(radians(v_rlat)) * cos(radians(s.stop_lat)) *
        cos(radians(s.stop_lng) - radians(v_rlng)) +
        sin(radians(v_rlat)) * sin(radians(s.stop_lat))
      ))))
    END ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_best_rider_for_order(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_rider_route_order(uuid) TO authenticated;