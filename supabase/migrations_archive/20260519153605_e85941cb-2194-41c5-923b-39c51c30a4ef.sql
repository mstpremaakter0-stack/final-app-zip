CREATE OR REPLACE FUNCTION public.rider_accept_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_req RECORD; v_order RECORD; v_rider RECORD; v_rest RECORD;
  v_first_km numeric; v_first_fee numeric; v_per_km numeric; v_min_fee numeric; v_max_conc int;
  v_dist_r2rest numeric; v_dist_rest2cust numeric; v_total_km numeric; v_charge numeric;
  v_active_cnt int; v_last_deliv timestamptz;
BEGIN
  SELECT * INTO v_req FROM rider_order_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','request_not_found'); END IF;
  IF v_req.status <> 'pending' THEN RETURN jsonb_build_object('ok',false,'reason','already_responded'); END IF;
  IF v_req.expires_at <= now() THEN RETURN jsonb_build_object('ok',false,'reason','expired'); END IF;

  SELECT * INTO v_order FROM online_orders WHERE id = v_req.online_order_id FOR UPDATE;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason','already_assigned'); END IF;

  SELECT * INTO v_rider FROM riders WHERE id = v_req.rider_id;
  IF NOT FOUND OR v_rider.is_online = false THEN
    RETURN jsonb_build_object('ok',false,'reason','rider_offline');
  END IF;

  -- 5-min cooldown re-check
  SELECT max(delivered_at) INTO v_last_deliv FROM online_orders
   WHERE rider_id = v_rider.id AND status = 'delivered' AND delivered_at IS NOT NULL;
  IF v_last_deliv IS NOT NULL AND v_last_deliv > now() - interval '5 minutes' THEN
    RETURN jsonb_build_object('ok',false,'reason','cooldown',
      'message','শেষ ডেলিভারির পর ৫ মিনিট অপেক্ষা করুন',
      'wait_seconds', extract(epoch from (v_last_deliv + interval '5 minutes' - now()))::int);
  END IF;

  -- Concurrency cap
  SELECT COALESCE(rider_max_concurrent,2),
         COALESCE(pricing_first_km,3),
         COALESCE(pricing_first_km_flat_fee,40),
         COALESCE(pricing_per_km_after,15),
         COALESCE(online_min_delivery_fee,30)
    INTO v_max_conc, v_first_km, v_first_fee, v_per_km, v_min_fee
    FROM platform_settings WHERE id = 1;

  SELECT count(*) INTO v_active_cnt FROM online_orders
   WHERE rider_id = v_rider.id AND status IN ('ready','picked_up','on_the_way');
  IF v_active_cnt >= COALESCE(v_rider.max_concurrent, v_max_conc) THEN
    RETURN jsonb_build_object('ok',false,'reason','at_capacity',
      'message', format('সর্বোচ্চ %sটি একসাথে accept করা যাবে', COALESCE(v_rider.max_concurrent, v_max_conc)));
  END IF;

  -- Distance calculation
  SELECT id, latitude, longitude INTO v_rest FROM restaurants WHERE id = v_order.restaurant_id;
  v_dist_r2rest := COALESCE(public._haversine_km(
    v_rider.current_lat::float8, v_rider.current_lng::float8,
    v_rest.latitude::float8, v_rest.longitude::float8), 0);
  v_dist_rest2cust := COALESCE(public._haversine_km(
    v_rest.latitude::float8, v_rest.longitude::float8,
    v_order.customer_lat::float8, v_order.customer_lng::float8), 0);
  v_total_km := v_dist_r2rest + v_dist_rest2cust;

  -- Delivery charge: flat fee for first N km + per-km after
  v_charge := v_first_fee + GREATEST(0, v_total_km - v_first_km) * v_per_km;
  IF v_charge < v_min_fee THEN v_charge := v_min_fee; END IF;
  v_charge := round(v_charge::numeric, 0);

  -- Accept request, assign order
  UPDATE rider_order_requests
     SET status = 'accepted', responded_at = now()
   WHERE id = p_request_id;

  UPDATE online_orders SET
    rider_id = v_rider.id,
    rider_assigned_at = now(),
    distance_km = round(v_total_km::numeric, 2),
    delivery_charge = v_charge,
    delivery_fee = COALESCE(delivery_fee, v_charge)
   WHERE id = v_order.id;

  -- Expire siblings
  UPDATE rider_order_requests
     SET status = 'expired', responded_at = now()
   WHERE online_order_id = v_order.id AND id <> p_request_id AND status = 'pending';

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'distance_rider_to_restaurant_km', round(v_dist_r2rest::numeric, 2),
    'distance_restaurant_to_customer_km', round(v_dist_rest2cust::numeric, 2),
    'total_km', round(v_total_km::numeric, 2),
    'delivery_charge', v_charge
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.rider_accept_request(uuid) TO authenticated;