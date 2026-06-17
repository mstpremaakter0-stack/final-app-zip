-- Try to assign the order directly to a rider already handling another order
-- at the same restaurant. Returns true if a batched request was created.
CREATE OR REPLACE FUNCTION public.rider_dispatch_try_batch(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_rider_id uuid;
  v_timeout_sec int;
BEGIN
  SELECT id, restaurant_id, rider_id, status, fulfillment_type
    INTO v_order FROM online_orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.rider_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_order');
  END IF;
  IF v_order.fulfillment_type <> 'delivery'
     OR v_order.status NOT IN ('confirmed','preparing','ready') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'wrong_state');
  END IF;
  IF EXISTS (SELECT 1 FROM rider_order_requests
              WHERE online_order_id = p_order_id
                AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok', true, 'already_pending', true);
  END IF;

  SELECT b.rider_id INTO v_rider_id
  FROM public.find_batch_candidate_rider(v_order.restaurant_id) b
  LIMIT 1;

  IF v_rider_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_batch_candidate');
  END IF;

  -- Skip if already offered to this rider for this order
  IF EXISTS (SELECT 1 FROM rider_order_requests
              WHERE online_order_id = p_order_id AND rider_id = v_rider_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_offered');
  END IF;

  SELECT COALESCE(rider_request_timeout_sec, 30)
    INTO v_timeout_sec FROM platform_settings WHERE id = 1;

  INSERT INTO rider_order_requests (online_order_id, rider_id, status, distance_km, sent_at, expires_at)
  VALUES (p_order_id, v_rider_id, 'pending', 0,
          now(), now() + (v_timeout_sec || ' seconds')::interval);

  RETURN jsonb_build_object('ok', true, 'rider_id', v_rider_id, 'batched', true);
END;
$$;

-- Update tick to try batch first
CREATE OR REPLACE FUNCTION public.rider_dispatch_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_expired int := 0; v_advanced int := 0; v_batched int := 0; o RECORD; v_res jsonb;
BEGIN
  UPDATE rider_order_requests SET status = 'expired', responded_at = now()
   WHERE status = 'pending' AND expires_at <= now();
  GET DIAGNOSTICS v_expired = ROW_COUNT;

  FOR o IN
    SELECT id FROM online_orders
     WHERE rider_id IS NULL AND fulfillment_type = 'delivery'
       AND status IN ('confirmed','preparing','ready')
       AND created_at > now() - interval '30 minutes'
       AND NOT EXISTS (
         SELECT 1 FROM rider_order_requests rr
          WHERE rr.online_order_id = online_orders.id
            AND rr.status = 'pending' AND rr.expires_at > now()
       )
  LOOP
    v_res := public.rider_dispatch_try_batch(o.id);
    IF (v_res->>'batched')::boolean IS TRUE THEN
      v_batched := v_batched + 1;
    ELSE
      PERFORM public.rider_dispatch_next(o.id);
      v_advanced := v_advanced + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('expired', v_expired, 'advanced', v_advanced, 'batched', v_batched);
END;
$$;

GRANT EXECUTE ON FUNCTION public.rider_dispatch_try_batch(uuid) TO authenticated, service_role;