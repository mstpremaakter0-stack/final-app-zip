
CREATE OR REPLACE FUNCTION public.assign_online_order_to_rider(p_order_id uuid)
RETURNS public.online_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.online_orders;
  v_restaurant public.restaurants;
  v_entry_user_id uuid;
  v_dist numeric;
  v_charge numeric;
  v_balance numeric;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  SELECT * INTO v_restaurant FROM public.restaurants WHERE id = v_order.restaurant_id;
  IF v_restaurant.owner_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Find or create owner's entry profile
  SELECT id INTO v_entry_user_id FROM public.entry_users WHERE user_id = auth.uid() LIMIT 1;
  IF v_entry_user_id IS NULL THEN
    INSERT INTO public.entry_users (user_id, name, phone, wallet_balance, is_active)
    VALUES (auth.uid(), COALESCE(v_restaurant.name, 'Owner'), COALESCE(v_restaurant.phone, ''), 0, true)
    RETURNING id INTO v_entry_user_id;
  END IF;

  -- If already assigned to entry, just return (idempotent)
  IF v_order.entry_user_id IS NOT NULL AND v_order.source = 'entry' THEN
    RETURN v_order;
  END IF;

  -- Compute distance if missing
  v_dist := v_order.distance_km;
  IF (v_dist IS NULL OR v_dist = 0)
     AND v_order.customer_lat IS NOT NULL AND v_order.customer_lng IS NOT NULL
     AND v_restaurant.latitude IS NOT NULL AND v_restaurant.longitude IS NOT NULL THEN
    v_dist := 2 * 6371 * asin(sqrt(
      power(sin(radians((v_order.customer_lat - v_restaurant.latitude) / 2)), 2)
      + cos(radians(v_restaurant.latitude)) * cos(radians(v_order.customer_lat))
        * power(sin(radians((v_order.customer_lng - v_restaurant.longitude) / 2)), 2)
    ));
  END IF;
  IF v_dist IS NULL THEN v_dist := 0; END IF;

  -- Compute wallet deduction = delivery_fee (or recompute from km)
  v_charge := v_order.delivery_fee;
  IF v_charge IS NULL OR v_charge = 0 THEN
    v_charge := round(v_dist * COALESCE(v_restaurant.online_delivery_fee_per_km, 0));
  END IF;

  -- Deduct from wallet
  IF v_charge > 0 THEN
    SELECT wallet_balance INTO v_balance FROM public.entry_users WHERE id = v_entry_user_id FOR UPDATE;
    IF v_balance IS NULL OR v_balance < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম — রিচার্জ করুন (দরকার ৳%, আছে ৳%)', v_charge, COALESCE(v_balance,0);
    END IF;
    UPDATE public.entry_users
      SET wallet_balance = wallet_balance - v_charge, updated_at = now()
      WHERE id = v_entry_user_id;
    INSERT INTO public.entry_wallet_transactions
      (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (v_entry_user_id, v_charge, 'deduction', 'approved',
            'Rider-call ' || v_order.order_code, v_order.id);
  END IF;

  -- Update order: attach to entry, set status ready (rider pickup signal)
  UPDATE public.online_orders SET
    entry_user_id = v_entry_user_id,
    source = 'entry',
    distance_km = v_dist,
    delivery_charge = v_charge,
    status = CASE WHEN status IN ('pending','confirmed','preparing') THEN 'ready'::online_order_status ELSE status END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_online_order_to_rider(uuid) TO authenticated;
