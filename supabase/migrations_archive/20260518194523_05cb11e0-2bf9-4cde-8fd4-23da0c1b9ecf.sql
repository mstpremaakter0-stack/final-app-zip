
CREATE OR REPLACE FUNCTION public.dispatch_order_to_specific_rider(p_order_id uuid, p_rider_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_restaurant uuid;
  v_caller uuid := auth.uid();
  v_request_id uuid;
  v_existing uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT oo.restaurant_id, r.owner_id INTO v_restaurant, v_owner
  FROM online_orders oo
  JOIN restaurants r ON r.id = oo.restaurant_id
  WHERE oo.id = p_order_id;

  IF v_restaurant IS NULL THEN
    RAISE EXCEPTION 'order not found';
  END IF;

  IF v_owner <> v_caller AND NOT (has_role(v_caller,'admin') OR has_role(v_caller,'super_admin')) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- Verify rider is active/approved
  IF NOT EXISTS (
    SELECT 1 FROM riders WHERE id = p_rider_id AND is_active = true AND verification_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'rider not eligible';
  END IF;

  -- Reuse pending request if exists, else create one
  SELECT id INTO v_existing FROM rider_order_requests
  WHERE online_order_id = p_order_id AND rider_id = p_rider_id AND status = 'pending'
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    UPDATE rider_order_requests
      SET expires_at = now() + interval '30 seconds',
          sent_at = now()
      WHERE id = v_existing
      RETURNING id INTO v_request_id;
  ELSE
    INSERT INTO rider_order_requests (online_order_id, rider_id, status, expires_at, sent_at)
    VALUES (p_order_id, p_rider_id, 'pending', now() + interval '30 seconds', now())
    RETURNING id INTO v_request_id;
  END IF;

  RETURN jsonb_build_object('request_id', v_request_id, 'rider_id', p_rider_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.dispatch_order_to_specific_rider(uuid, uuid) TO authenticated;
