
-- Allow assigned rider to read & update their orders (in addition to existing public-read + owner-update)
DROP POLICY IF EXISTS "Rider sees own assigned orders" ON public.online_orders;
CREATE POLICY "Rider sees own assigned orders"
  ON public.online_orders FOR SELECT TO authenticated
  USING (rider_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.riders r WHERE r.id = online_orders.rider_id AND r.user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Rider updates own assigned orders" ON public.online_orders;
CREATE POLICY "Rider updates own assigned orders"
  ON public.online_orders FOR UPDATE TO authenticated
  USING (rider_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.riders r WHERE r.id = online_orders.rider_id AND r.user_id = auth.uid()
  ));

-- Rewrite assign_online_order_to_rider to use riders table + pricing tiers
CREATE OR REPLACE FUNCTION public.assign_online_order_to_rider(p_order_id uuid)
RETURNS public.online_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.online_orders;
  v_restaurant public.restaurants;
  v_dist numeric;
  v_charge numeric;
  v_payout numeric;
  v_rider_id uuid;
  v_rider_phone text;
  v_entry_user_id uuid;
  v_balance numeric;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  SELECT * INTO v_restaurant FROM public.restaurants WHERE id = v_order.restaurant_id;
  IF v_restaurant.owner_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Idempotent: already has a rider
  IF v_order.rider_id IS NOT NULL THEN
    RETURN v_order;
  END IF;

  -- Distance restaurant -> customer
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

  -- Pricing tier (super-admin managed)
  SELECT t.restaurant_charge, t.rider_payout INTO v_charge, v_payout
  FROM public.pick_delivery_tier(v_dist) t;

  -- Fallback if no tier matches: keep existing delivery_fee, payout = 0
  IF v_charge IS NULL THEN v_charge := COALESCE(v_order.delivery_fee, 0); END IF;
  IF v_payout IS NULL THEN v_payout := 0; END IF;

  -- Deduct restaurant_charge from owner's entry wallet (acts as restaurant wallet)
  SELECT id INTO v_entry_user_id FROM public.entry_users WHERE user_id = auth.uid() LIMIT 1;
  IF v_entry_user_id IS NULL THEN
    INSERT INTO public.entry_users (user_id, name, phone, wallet_balance, is_active)
    VALUES (auth.uid(), COALESCE(v_restaurant.name, 'Owner'), COALESCE(v_restaurant.phone, ''), 0, true)
    RETURNING id INTO v_entry_user_id;
  END IF;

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

  -- Find nearest rider
  SELECT r.rider_id INTO v_rider_id
  FROM public.find_nearest_available_rider(v_order.restaurant_id) r
  LIMIT 1;

  IF v_rider_id IS NOT NULL THEN
    SELECT phone INTO v_rider_phone FROM public.riders WHERE id = v_rider_id;
  END IF;

  UPDATE public.online_orders SET
    rider_id = v_rider_id,
    rider_phone = v_rider_phone,
    rider_assigned_at = CASE WHEN v_rider_id IS NOT NULL THEN now() ELSE rider_assigned_at END,
    rider_payout = v_payout,
    distance_km = v_dist,
    delivery_charge = v_charge,
    delivery_fee = COALESCE(NULLIF(delivery_fee,0), v_charge),
    assignment_attempts = COALESCE(assignment_attempts,0) + 1,
    status = CASE WHEN status IN ('pending','confirmed','preparing') THEN 'ready'::online_order_status ELSE status END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_online_order_to_rider(uuid) TO authenticated;
