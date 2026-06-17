
-- Phase C: customer-facing rider info RPC (name, phone, vehicle, rating)
CREATE OR REPLACE FUNCTION public.get_order_rider_public_info(p_order_code text)
RETURNS TABLE(
  rider_id uuid,
  name text,
  phone text,
  vehicle_type text,
  vehicle_no text,
  rating numeric,
  total_deliveries integer,
  current_lat numeric,
  current_lng numeric,
  location_updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.name, r.phone, r.vehicle_type, r.vehicle_no,
         r.rating, r.total_deliveries,
         r.current_lat, r.current_lng, r.location_updated_at
  FROM public.online_orders o
  JOIN public.riders r ON r.id = o.rider_id
  WHERE o.order_code = p_order_code
    AND o.rider_id IS NOT NULL
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_rider_public_info(text) TO anon, authenticated;
