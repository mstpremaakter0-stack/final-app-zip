CREATE OR REPLACE FUNCTION public.handle_new_entry_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role public.entry_user_role;
  v_source public.entry_user_source;
BEGIN
  IF (NEW.raw_user_meta_data->>'is_entry_user') = 'true' THEN
    v_role := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'entry_role','')::public.entry_user_role,
      'customer'::public.entry_user_role
    );
    v_source := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'entry_source','')::public.entry_user_source,
      'master_link'::public.entry_user_source
    );

    INSERT INTO public.entry_users (user_id, name, phone, role, source, verification_status)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
      NEW.raw_user_meta_data->>'phone',
      v_role,
      v_source,
      CASE
        WHEN v_source = 'flavor_owner'::public.entry_user_source THEN 'approved'::entry_verification_status
        ELSE 'unsubmitted'::entry_verification_status
      END
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prepare_entry_order_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tier RECORD;
  v_surch RECORD;
  v_charge numeric;
  v_payout numeric;
  v_balance numeric;
  v_entry public.entry_users%ROWTYPE;
BEGIN
  IF NEW.source = 'entry'::online_order_source
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.entry_user_id IS NOT NULL THEN

    SELECT * INTO v_entry
      FROM public.entry_users
     WHERE id = NEW.entry_user_id;

    IF NOT FOUND OR v_entry.is_active IS NOT TRUE OR v_entry.verification_status <> 'approved'::entry_verification_status THEN
      RAISE EXCEPTION 'Entry account approved না হলে order entry করা যাবে না';
    END IF;

    SELECT * INTO v_tier FROM public.pick_delivery_tier(COALESCE(NEW.distance_km, 0));
    v_charge := COALESCE(v_tier.restaurant_charge, NULLIF(NEW.delivery_charge, 0), NULLIF(NEW.delivery_fee, 0), 0);
    v_payout := COALESCE(v_tier.rider_payout, NULLIF(NEW.rider_payout, 0), 0);

    IF v_charge <= 0 THEN
      SELECT COALESCE(online_min_delivery_fee, 35), COALESCE(rider_commission_per_order, 30)
        INTO v_charge, v_payout
        FROM public.platform_settings
       WHERE id = 1;
    END IF;

    SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
    v_charge := COALESCE(v_surch.final_charge, v_charge);
    v_payout := COALESCE(v_surch.final_payout, v_payout);

    SELECT wallet_balance INTO v_balance
      FROM public.entry_users
     WHERE id = NEW.entry_user_id;

    IF COALESCE(v_balance, 0) < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম (৳% প্রয়োজন, আছে ৳%)। রিচার্জ করুন।', v_charge, COALESCE(v_balance, 0);
    END IF;

    NEW.delivery_charge := v_charge;
    NEW.delivery_fee := v_charge;
    NEW.rider_payout := v_payout;
    NEW.total := COALESCE(NEW.subtotal, 0) + v_charge + COALESCE(NEW.platform_fee, 0);
    IF NEW.status = 'pending'::online_order_status THEN
      NEW.status := 'confirmed'::online_order_status;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prepare_order_for_rider_dispatch(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_rest RECORD;
  v_owner_id uuid;
  v_entry_user_id uuid;
  v_entry public.entry_users%ROWTYPE;
  v_balance numeric;
  v_dist numeric := 0;
  v_tier RECORD;
  v_charge numeric := 0;
  v_payout numeric := 0;
  v_surch RECORD;
  v_already_debited boolean := false;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  IF COALESCE(v_order.fulfillment_type, 'delivery') NOT IN ('delivery', 'preorder_delivery') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_delivery', 'message', 'এটি ডেলিভারি অর্ডার নয়');
  END IF;

  IF v_order.entry_user_id IS NOT NULL THEN
    v_entry_user_id := v_order.entry_user_id;
  ELSIF v_order.restaurant_id IS NOT NULL THEN
    SELECT r.id, r.owner_id, r.latitude, r.longitude
      INTO v_rest
      FROM public.restaurants r
     WHERE r.id = v_order.restaurant_id;

    IF v_rest.owner_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'restaurant_not_found', 'message', 'রেস্টুরেন্ট পাওয়া যায়নি');
    END IF;

    v_owner_id := v_rest.owner_id;
    SELECT id INTO v_entry_user_id FROM public.entry_users WHERE user_id = v_owner_id;

    IF v_entry_user_id IS NULL THEN
      INSERT INTO public.entry_users (user_id, name, phone, wallet_balance, is_active, verification_status, role, source, trust_score)
      SELECT v_owner_id,
             COALESCE(p.full_name, p.phone, 'Owner'),
             p.phone,
             0,
             true,
             'approved'::entry_verification_status,
             'shop'::entry_user_role,
             'flavor_owner'::entry_user_source,
             100
        FROM public.profiles p
       WHERE p.id = v_owner_id
      ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
      RETURNING id INTO v_entry_user_id;

      IF v_entry_user_id IS NULL THEN
        INSERT INTO public.entry_users (user_id, name, wallet_balance, is_active, verification_status, role, source)
        VALUES (v_owner_id, 'Owner', 0, true, 'approved'::entry_verification_status, 'shop'::entry_user_role, 'flavor_owner'::entry_user_source)
        ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
        RETURNING id INTO v_entry_user_id;
      END IF;
    END IF;
  ELSE
    RETURN jsonb_build_object('ok', false, 'reason', 'entry_user_missing', 'message', 'Entry account পাওয়া যায়নি');
  END IF;

  SELECT * INTO v_entry FROM public.entry_users WHERE id = v_entry_user_id;
  IF NOT FOUND OR v_entry.is_active IS NOT TRUE OR v_entry.verification_status <> 'approved'::entry_verification_status THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'entry_not_approved', 'message', 'Entry account approved না হলে rider dispatch হবে না');
  END IF;

  IF v_order.restaurant_id IS NOT NULL AND v_rest.id IS NULL THEN
    SELECT r.id, r.owner_id, r.latitude, r.longitude
      INTO v_rest
      FROM public.restaurants r
     WHERE r.id = v_order.restaurant_id;
  END IF;

  IF v_rest.latitude IS NOT NULL AND v_rest.longitude IS NOT NULL
     AND v_order.customer_lat IS NOT NULL AND v_order.customer_lng IS NOT NULL THEN
    v_dist := COALESCE(public._haversine_km(
      v_rest.latitude::float8, v_rest.longitude::float8,
      v_order.customer_lat::float8, v_order.customer_lng::float8
    ), 0);
  ELSE
    v_dist := COALESCE(v_order.distance_km, 0);
  END IF;

  SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist);
  v_charge := COALESCE(v_tier.restaurant_charge, NULLIF(v_order.delivery_charge, 0), NULLIF(v_order.delivery_fee, 0), 0);
  v_payout := COALESCE(v_tier.rider_payout, NULLIF(v_order.rider_payout, 0), 0);

  IF v_charge <= 0 THEN
    SELECT COALESCE(online_min_delivery_fee, 35), COALESCE(rider_commission_per_order, 30)
      INTO v_charge, v_payout
      FROM public.platform_settings
     WHERE id = 1;
  END IF;

  SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
  v_charge := COALESCE(v_surch.final_charge, v_charge);
  v_payout := COALESCE(v_surch.final_payout, v_payout);

  SELECT EXISTS (
    SELECT 1 FROM public.entry_wallet_transactions
     WHERE related_order_id = v_order.id
       AND type = 'deduction'
       AND status = 'approved'
  ) INTO v_already_debited;

  IF NOT v_already_debited AND v_charge > 0 THEN
    SELECT wallet_balance INTO v_balance
      FROM public.entry_users
     WHERE id = v_entry_user_id
     FOR UPDATE;

    IF COALESCE(v_balance, 0) < v_charge THEN
      RETURN jsonb_build_object(
        'ok', false,
        'reason', 'insufficient_wallet',
        'message', format('ওয়ালেট ব্যালেন্স কম (৳%s প্রয়োজন, আছে ৳%s)। রিচার্জ করুন।', v_charge, COALESCE(v_balance, 0)),
        'required', v_charge,
        'available', COALESCE(v_balance, 0)
      );
    END IF;
  END IF;

  UPDATE public.online_orders
     SET entry_user_id = v_entry_user_id,
         source = CASE WHEN source = 'public' THEN 'entry'::online_order_source ELSE source END,
         status = CASE
           WHEN source = 'entry' AND status = 'pending' THEN 'confirmed'::online_order_status
           ELSE status
         END,
         delivery_charge = v_charge,
         rider_payout = v_payout,
         distance_km = ROUND(v_dist::numeric, 2),
         delivery_fee = CASE WHEN source = 'entry' THEN v_charge ELSE delivery_fee END,
         total = CASE WHEN source = 'entry' THEN COALESCE(subtotal, 0) + v_charge + COALESCE(platform_fee, 0) ELSE total END,
         updated_at = now()
   WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'entry_user_id', v_entry_user_id,
    'distance_km', ROUND(v_dist::numeric, 2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout,
    'already_debited', v_already_debited
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.rider_accept_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_req RECORD; v_order RECORD; v_rider RECORD; v_rest RECORD;
  v_first_km numeric; v_first_fee numeric; v_per_km numeric; v_min_fee numeric; v_max_conc int;
  v_dist_r2pickup numeric := 0; v_dist_pickup2cust numeric := 0; v_total_km numeric := 0; v_charge numeric;
  v_payout numeric; v_active_cnt int; v_last_deliv timestamptz; v_surch RECORD;
  v_base_payout numeric; v_tier RECORD; v_eligible_cnt int;
  v_pickup_lat numeric; v_pickup_lng numeric;
BEGIN
  SELECT * INTO v_req FROM public.rider_order_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'request_not_found'); END IF;
  IF v_req.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_responded'); END IF;
  IF v_req.expires_at <= now() THEN RETURN jsonb_build_object('ok', false, 'reason', 'expired'); END IF;

  SELECT * INTO v_order FROM public.online_orders WHERE id = v_req.online_order_id FOR UPDATE;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_assigned'); END IF;

  SELECT * INTO v_rider FROM public.riders WHERE id = v_req.rider_id;
  IF NOT FOUND OR v_rider.is_online = false THEN RETURN jsonb_build_object('ok', false, 'reason', 'rider_offline'); END IF;
  IF COALESCE(v_rider.last_ping_at, v_rider.location_updated_at, now() - interval '1 day') <= now() - interval '3 minutes' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'rider_stale', 'message', 'Rider GPS ping stale — আবার online হতে হবে');
  END IF;

  SELECT max(delivered_at) INTO v_last_deliv
    FROM public.online_orders
   WHERE rider_id = v_rider.id AND status = 'delivered' AND delivered_at IS NOT NULL;
  IF v_last_deliv IS NOT NULL AND v_last_deliv > now() - interval '5 minutes' THEN
    SELECT count(*) INTO v_eligible_cnt
      FROM public.rider_order_requests
     WHERE online_order_id = v_order.id AND status = 'pending' AND rider_id <> v_rider.id;
    IF v_eligible_cnt > 0 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'cooldown', 'message', 'শেষ ডেলিভারির পর ৫ মিনিট অপেক্ষা করুন', 'wait_seconds', extract(epoch from (v_last_deliv + interval '5 minutes' - now()))::int);
    END IF;
  END IF;

  SELECT COALESCE(rider_max_concurrent, 2), COALESCE(pricing_first_km, 3), COALESCE(pricing_first_km_flat_fee, 40), COALESCE(pricing_per_km_after, 15), COALESCE(online_min_delivery_fee, 30), COALESCE(rider_commission_per_order, 30)
    INTO v_max_conc, v_first_km, v_first_fee, v_per_km, v_min_fee, v_base_payout
    FROM public.platform_settings
   WHERE id = 1;

  SELECT count(*) INTO v_active_cnt
    FROM public.online_orders
   WHERE rider_id = v_rider.id AND status IN ('ready', 'picked_up', 'on_the_way');
  IF v_active_cnt >= COALESCE(v_rider.max_concurrent, v_max_conc) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'at_capacity', 'message', format('সর্বোচ্চ %sটি একসাথে accept করা যাবে', COALESCE(v_rider.max_concurrent, v_max_conc)));
  END IF;

  IF v_order.restaurant_id IS NOT NULL THEN
    SELECT id, latitude, longitude INTO v_rest FROM public.restaurants WHERE id = v_order.restaurant_id;
    v_pickup_lat := v_rest.latitude;
    v_pickup_lng := v_rest.longitude;
  END IF;
  v_pickup_lat := COALESCE(v_pickup_lat, NULLIF(v_order.service_details->>'pickup_lat', '')::numeric, v_order.customer_lat);
  v_pickup_lng := COALESCE(v_pickup_lng, NULLIF(v_order.service_details->>'pickup_lng', '')::numeric, v_order.customer_lng);

  IF v_pickup_lat IS NOT NULL AND v_pickup_lng IS NOT NULL AND v_rider.current_lat IS NOT NULL AND v_rider.current_lng IS NOT NULL THEN
    v_dist_r2pickup := COALESCE(public._haversine_km(v_rider.current_lat::float8, v_rider.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8), 0);
  END IF;
  IF v_pickup_lat IS NOT NULL AND v_pickup_lng IS NOT NULL AND v_order.customer_lat IS NOT NULL AND v_order.customer_lng IS NOT NULL THEN
    v_dist_pickup2cust := COALESCE(public._haversine_km(v_pickup_lat::float8, v_pickup_lng::float8, v_order.customer_lat::float8, v_order.customer_lng::float8), COALESCE(v_order.distance_km, 0));
  ELSE
    v_dist_pickup2cust := COALESCE(v_order.distance_km, 0);
  END IF;
  v_total_km := v_dist_r2pickup + v_dist_pickup2cust;

  IF COALESCE(v_order.delivery_charge, 0) > 0 AND COALESCE(v_order.rider_payout, 0) > 0 THEN
    v_charge := v_order.delivery_charge;
    v_payout := v_order.rider_payout;
  ELSE
    SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist_pickup2cust);
    IF v_tier.restaurant_charge IS NOT NULL THEN
      v_charge := v_tier.restaurant_charge;
      v_payout := v_tier.rider_payout;
    ELSE
      v_charge := v_first_fee + GREATEST(0, v_total_km - v_first_km) * v_per_km;
      IF v_charge < v_min_fee THEN v_charge := v_min_fee; END IF;
      v_charge := round(v_charge::numeric, 0);
      v_payout := v_base_payout;
    END IF;
    SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
    v_charge := COALESCE(v_surch.final_charge, v_charge);
    v_payout := COALESCE(v_surch.final_payout, v_payout);
  END IF;

  UPDATE public.rider_order_requests SET status = 'accepted', responded_at = now() WHERE id = p_request_id;

  UPDATE public.online_orders SET
    rider_id = v_rider.id,
    rider_phone = v_rider.phone,
    rider_assigned_at = now(),
    distance_km = COALESCE(distance_km, round(v_dist_pickup2cust::numeric, 2)),
    delivery_charge = v_charge,
    rider_payout = v_payout,
    delivery_fee = COALESCE(NULLIF(delivery_fee, 0), v_charge),
    updated_at = now()
   WHERE id = v_order.id;

  UPDATE public.rider_order_requests
     SET status = 'expired', responded_at = now()
   WHERE online_order_id = v_order.id AND id <> p_request_id AND status = 'pending';

  RETURN jsonb_build_object('ok', true, 'order_id', v_order.id, 'distance_km', round(v_total_km::numeric, 2), 'total_km', round(v_total_km::numeric, 2), 'delivery_charge', v_charge, 'rider_payout', v_payout);
END;
$function$;