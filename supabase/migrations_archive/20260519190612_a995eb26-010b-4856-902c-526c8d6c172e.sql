-- ============================================================
-- Workflow hardening: public owner-call + entry dispatch share one wallet/tier path
-- ============================================================

-- 1) Super-admin tier picker: below first tier uses first tier, above last tier uses last tier
CREATE OR REPLACE FUNCTION public.pick_delivery_tier(p_distance_km numeric)
RETURNS TABLE(restaurant_charge numeric, rider_payout numeric)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH active_tiers AS (
    SELECT t.*
    FROM public.delivery_pricing_tiers t
    WHERE t.active IS TRUE
  ), exact_tier AS (
    SELECT t.restaurant_charge, t.rider_payout, 1 AS priority, t.sort_order
    FROM active_tiers t
    WHERE COALESCE(p_distance_km, 0) >= t.min_km
      AND COALESCE(p_distance_km, 0) <= t.max_km
    ORDER BY t.sort_order ASC
    LIMIT 1
  ), low_tier AS (
    SELECT t.restaurant_charge, t.rider_payout, 2 AS priority, t.sort_order
    FROM active_tiers t
    WHERE COALESCE(p_distance_km, 0) < (SELECT min(min_km) FROM active_tiers)
    ORDER BY t.sort_order ASC
    LIMIT 1
  ), high_tier AS (
    SELECT t.restaurant_charge, t.rider_payout, 3 AS priority, t.sort_order
    FROM active_tiers t
    WHERE COALESCE(p_distance_km, 0) > (SELECT max(max_km) FROM active_tiers)
    ORDER BY t.sort_order DESC
    LIMIT 1
  )
  SELECT x.restaurant_charge, x.rider_payout
  FROM (
    SELECT * FROM exact_tier
    UNION ALL SELECT * FROM low_tier
    UNION ALL SELECT * FROM high_tier
  ) x
  ORDER BY x.priority ASC, x.sort_order ASC
  LIMIT 1;
$function$;

-- 2) Shared preparation function: calculates tier, creates owner entry-wallet if needed, debits once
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
      INSERT INTO public.entry_users (user_id, name, phone, wallet_balance, is_active, verification_status, role, trust_score)
      SELECT v_owner_id,
             COALESCE(p.full_name, p.phone, 'Owner'),
             p.phone,
             0,
             true,
             'approved'::entry_verification_status,
             'shop'::entry_user_role,
             100
        FROM public.profiles p
       WHERE p.id = v_owner_id
      ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
      RETURNING id INTO v_entry_user_id;

      IF v_entry_user_id IS NULL THEN
        INSERT INTO public.entry_users (user_id, name, wallet_balance, is_active, verification_status, role)
        VALUES (v_owner_id, 'Owner', 0, true, 'approved'::entry_verification_status, 'shop'::entry_user_role)
        ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
        RETURNING id INTO v_entry_user_id;
      END IF;
    END IF;
  ELSE
    RETURN jsonb_build_object('ok', false, 'reason', 'entry_user_missing', 'message', 'Entry account পাওয়া যায়নি');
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

    UPDATE public.entry_users
       SET wallet_balance = wallet_balance - v_charge,
           updated_at = now()
     WHERE id = v_entry_user_id;

    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (v_entry_user_id, v_charge, 'deduction', 'approved', 'Rider dispatch ' || v_order.order_code, v_order.id);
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

-- 3) Owner/public rider call: prepare wallet/tier first, then broadcast nearest rider
CREATE OR REPLACE FUNCTION public.assign_online_order_to_rider(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_prepare jsonb;
  v_dispatch jsonb;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found'); END IF;

  IF COALESCE(v_order.fulfillment_type, 'delivery') NOT IN ('delivery', 'preorder_delivery') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_delivery', 'message', 'এটি ডেলিভারি অর্ডার নয়');
  END IF;
  IF v_order.rider_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already_assigned', true);
  END IF;
  IF v_order.source = 'public' AND v_order.status = 'pending' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_confirmed', 'message', 'অর্ডার আগে Confirm করুন');
  END IF;
  IF v_order.status NOT IN ('pending', 'confirmed', 'preparing', 'ready') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'wrong_status', 'status', v_order.status);
  END IF;

  IF EXISTS (SELECT 1 FROM public.rider_order_requests WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok', true, 'already_pending', true, 'message', 'রাইডারকে ইতিমধ্যেই রিকোয়েস্ট পাঠানো হয়েছে');
  END IF;

  v_prepare := public.prepare_order_for_rider_dispatch(p_order_id);
  IF COALESCE((v_prepare->>'ok')::boolean, false) IS NOT TRUE THEN
    RETURN v_prepare;
  END IF;

  v_dispatch := public.rider_dispatch_next(p_order_id);

  RETURN v_prepare || jsonb_build_object(
    'ok', true,
    'dispatch', v_dispatch,
    'rider_id', v_dispatch->>'rider_id',
    'rider_name', v_dispatch->>'rider_name',
    'no_rider', CASE WHEN (v_dispatch->>'reason') = 'no_rider_available' THEN true ELSE false END,
    'already_pending', COALESCE((v_dispatch->>'already_pending')::boolean, false)
  );
END;
$function$;

-- 4) Entry order insert: defensive wallet/tier preparation before row is saved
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
BEGIN
  IF NEW.source = 'entry'::online_order_source
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.entry_user_id IS NOT NULL THEN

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
     WHERE id = NEW.entry_user_id
     FOR UPDATE;

    IF COALESCE(v_balance, 0) < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম (৳% প্রয়োজন, আছে ৳%)। রিচার্জ করুন।', v_charge, COALESCE(v_balance, 0);
    END IF;

    UPDATE public.entry_users
       SET wallet_balance = wallet_balance - v_charge,
           updated_at = now()
     WHERE id = NEW.entry_user_id;

    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (NEW.entry_user_id, v_charge, 'deduction', 'approved', 'Entry order dispatch ' || NEW.order_code, NEW.id);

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

DROP TRIGGER IF EXISTS trg_prepare_entry_order_before_insert ON public.online_orders;
CREATE TRIGGER trg_prepare_entry_order_before_insert
BEFORE INSERT ON public.online_orders
FOR EACH ROW
EXECUTE FUNCTION public.prepare_entry_order_before_insert();

-- 5) Smart dispatch: supports restaurant orders and outside-entry orders, soft cooldown, wider fallback
CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_rest RECORD;
  v_pick RECORD;
  v_nearest numeric;
  v_timeout_sec int;
  v_max_conc int;
  v_max_radius numeric;
  v_radius_tier numeric;
  v_pickup_lat numeric;
  v_pickup_lng numeric;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found'); END IF;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok', true, 'already_assigned', true); END IF;
  IF COALESCE(v_order.fulfillment_type, 'delivery') NOT IN ('delivery', 'preorder_delivery') THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_delivery'); END IF;
  IF v_order.status = 'pending' THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_confirmed', 'message', 'অর্ডার আগে Confirm করুন'); END IF;
  IF v_order.status NOT IN ('confirmed', 'preparing', 'ready') THEN RETURN jsonb_build_object('ok', false, 'reason', 'wrong_status', 'status', v_order.status); END IF;

  IF EXISTS (SELECT 1 FROM public.rider_order_requests WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok', true, 'already_pending', true);
  END IF;

  IF v_order.restaurant_id IS NOT NULL THEN
    SELECT id, latitude, longitude INTO v_rest FROM public.restaurants WHERE id = v_order.restaurant_id;
    v_pickup_lat := v_rest.latitude;
    v_pickup_lng := v_rest.longitude;
  END IF;

  v_pickup_lat := COALESCE(v_pickup_lat, NULLIF(v_order.service_details->>'pickup_lat', '')::numeric, v_order.customer_lat);
  v_pickup_lng := COALESCE(v_pickup_lng, NULLIF(v_order.service_details->>'pickup_lng', '')::numeric, v_order.customer_lng);

  SELECT COALESCE(rider_request_timeout_sec, 30), COALESCE(rider_max_concurrent, 2), COALESCE(max_delivery_radius_km, 10)
    INTO v_timeout_sec, v_max_conc, v_max_radius
    FROM public.platform_settings
   WHERE id = 1;

  FOR v_radius_tier IN
    SELECT DISTINCT t FROM unnest(ARRAY[LEAST(3.0, v_max_radius), LEAST(6.0, v_max_radius), LEAST(10.0, v_max_radius), v_max_radius, 999.0]) AS t ORDER BY t
  LOOP
    WITH already AS (
      SELECT DISTINCT rider_id FROM public.rider_order_requests WHERE online_order_id = p_order_id
    ), active_counts AS (
      SELECT rider_id, count(*) cnt
        FROM public.online_orders
       WHERE status IN ('ready', 'picked_up', 'on_the_way') AND rider_id IS NOT NULL
       GROUP BY rider_id
    ), recent_deliv AS (
      SELECT rider_id, max(delivered_at) AS last_at
        FROM public.online_orders
       WHERE status = 'delivered' AND delivered_at IS NOT NULL
         AND delivered_at > now() - interval '5 minutes'
         AND rider_id IS NOT NULL
       GROUP BY rider_id
    ), eligible AS (
      SELECT r.id, r.user_id, r.name, r.rating,
             (r.accepted_count + r.rejected_count + r.expired_count) AS total_req,
             r.accepted_count,
             CASE WHEN v_pickup_lat IS NOT NULL AND v_pickup_lng IS NOT NULL AND r.current_lat IS NOT NULL AND r.current_lng IS NOT NULL
                  THEN public._haversine_km(r.current_lat::float8, r.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8)
                  ELSE COALESCE(v_order.distance_km, 0)
             END AS dist_km,
             CASE WHEN rd.rider_id IS NOT NULL THEN 1 ELSE 0 END AS cooldown_penalty
        FROM public.riders r
        LEFT JOIN active_counts ac ON ac.rider_id = r.id
        LEFT JOIN recent_deliv rd ON rd.rider_id = r.id
       WHERE r.is_online = true
         AND r.is_active = true
         AND r.verification_status = 'approved'
         AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '3 minutes'
         AND r.id NOT IN (SELECT rider_id FROM already)
         AND COALESCE(ac.cnt, 0) < COALESCE(r.max_concurrent, v_max_conc)
         AND (
           v_pickup_lat IS NULL OR v_pickup_lng IS NULL OR r.current_lat IS NULL OR r.current_lng IS NULL OR
           public._haversine_km(r.current_lat::float8, r.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8) <= v_radius_tier
         )
    )
    SELECT id, user_id, name, dist_km
      INTO v_pick
      FROM eligible
     ORDER BY cooldown_penalty ASC,
              floor(COALESCE(dist_km, 0))::int ASC,
              rating DESC,
              (CASE WHEN total_req = 0 THEN 1.0 ELSE accepted_count::numeric / NULLIF(total_req, 0)::numeric END) DESC,
              dist_km ASC NULLS LAST
     LIMIT 1;

    IF v_pick.id IS NOT NULL THEN EXIT; END IF;
  END LOOP;

  IF v_pick.id IS NULL THEN
    SELECT MIN(
             CASE WHEN v_pickup_lat IS NOT NULL AND v_pickup_lng IS NOT NULL AND r.current_lat IS NOT NULL AND r.current_lng IS NOT NULL
                  THEN public._haversine_km(r.current_lat::float8, r.current_lng::float8, v_pickup_lat::float8, v_pickup_lng::float8)
                  ELSE NULL
             END
           )
      INTO v_nearest
      FROM public.riders r
     WHERE r.is_online = true AND r.is_active = true AND r.verification_status = 'approved';

    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'no_rider_available',
      'nearest_rider_distance', v_nearest,
      'suggest_manual', true,
      'message', CASE WHEN v_nearest IS NULL THEN 'কোনো অনলাইন রাইডার নেই'
                      ELSE format('কাছাকাছি রাইডার নেই (নিকটতম ~%s কিমি)। নিজে assign করুন।', ROUND(v_nearest, 1)) END
    );
  END IF;

  INSERT INTO public.rider_order_requests (online_order_id, rider_id, status, distance_km, sent_at, expires_at)
  VALUES (p_order_id, v_pick.id, 'pending', v_pick.dist_km, now(), now() + (v_timeout_sec || ' seconds')::interval);

  UPDATE public.online_orders
     SET assignment_attempts = COALESCE(assignment_attempts, 0) + 1,
         updated_at = now()
   WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true, 'rider_id', v_pick.id, 'rider_user_id', v_pick.user_id, 'rider_name', v_pick.name, 'dist_km', v_pick.dist_km);
END;
$function$;

-- 6) Rider accept: respect prepared charge/payout, support outside orders, fill rider_phone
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

-- 7) Manual rider assignment must not bypass wallet/tier preparation
CREATE OR REPLACE FUNCTION public.dispatch_order_to_specific_rider(p_order_id uuid, p_rider_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
  v_restaurant uuid;
  v_caller uuid := auth.uid();
  v_request_id uuid;
  v_existing uuid;
  v_prepare jsonb;
  v_timeout_sec int;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;

  SELECT oo.restaurant_id, r.owner_id
    INTO v_restaurant, v_owner
    FROM public.online_orders oo
    LEFT JOIN public.restaurants r ON r.id = oo.restaurant_id
   WHERE oo.id = p_order_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'order not found'; END IF;

  IF v_owner IS NOT NULL AND v_owner <> v_caller AND NOT (public.has_role(v_caller, 'admin') OR public.has_role(v_caller, 'super_admin')) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.riders WHERE id = p_rider_id AND is_active = true AND verification_status = 'approved') THEN
    RAISE EXCEPTION 'rider not eligible';
  END IF;

  v_prepare := public.prepare_order_for_rider_dispatch(p_order_id);
  IF COALESCE((v_prepare->>'ok')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION '%', COALESCE(v_prepare->>'message', v_prepare->>'reason', 'dispatch preparation failed');
  END IF;

  SELECT COALESCE(rider_request_timeout_sec, 30) INTO v_timeout_sec FROM public.platform_settings WHERE id = 1;

  SELECT id INTO v_existing
    FROM public.rider_order_requests
   WHERE online_order_id = p_order_id AND rider_id = p_rider_id AND status = 'pending'
   LIMIT 1;

  IF v_existing IS NOT NULL THEN
    UPDATE public.rider_order_requests
       SET expires_at = now() + (v_timeout_sec || ' seconds')::interval,
           sent_at = now()
     WHERE id = v_existing
     RETURNING id INTO v_request_id;
  ELSE
    INSERT INTO public.rider_order_requests (online_order_id, rider_id, status, expires_at, sent_at)
    VALUES (p_order_id, p_rider_id, 'pending', now() + (v_timeout_sec || ' seconds')::interval, now())
    RETURNING id INTO v_request_id;
  END IF;

  UPDATE public.online_orders
     SET assignment_attempts = COALESCE(assignment_attempts, 0) + 1,
         updated_at = now()
   WHERE id = p_order_id;

  RETURN v_prepare || jsonb_build_object('request_id', v_request_id, 'rider_id', p_rider_id);
END;
$function$;

-- 8) DB auto-dispatch is entry-only; public online orders wait for owner “রাইডার কল”
CREATE OR REPLACE FUNCTION public.trigger_rider_dispatch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_res jsonb;
BEGIN
  IF NEW.rider_id IS NULL
     AND NEW.source = 'entry'::online_order_source
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.status IN ('confirmed'::online_order_status, 'preparing'::online_order_status, 'ready'::online_order_status)
     AND (
       TG_OP = 'INSERT'
       OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status)
     ) THEN
    v_res := public.rider_dispatch_next(NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

-- 9) Reject/expire should immediately rotate to the next eligible rider
CREATE OR REPLACE FUNCTION public.trg_redispatch_on_reject()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
BEGIN
  IF OLD.status = 'pending' AND NEW.status IN ('rejected', 'expired') THEN
    SELECT id, rider_id, status, fulfillment_type
      INTO v_order
      FROM public.online_orders
     WHERE id = NEW.online_order_id;

    IF v_order.id IS NOT NULL
       AND v_order.rider_id IS NULL
       AND COALESCE(v_order.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
       AND v_order.status IN ('confirmed', 'preparing', 'ready')
       AND NOT EXISTS (
         SELECT 1 FROM public.rider_order_requests
          WHERE online_order_id = NEW.online_order_id
            AND status = 'pending'
            AND expires_at > now()
       ) THEN
      PERFORM public.rider_dispatch_next(NEW.online_order_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_redispatch_on_reject ON public.rider_order_requests;
CREATE TRIGGER trg_redispatch_on_reject
AFTER UPDATE ON public.rider_order_requests
FOR EACH ROW
EXECUTE FUNCTION public.trg_redispatch_on_reject();

-- 10) Tick covers 2 hours, and uses direct next dispatch after batch fallback
CREATE OR REPLACE FUNCTION public.rider_dispatch_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_expired int := 0; v_advanced int := 0; v_batched int := 0; o RECORD; v_res jsonb;
BEGIN
  UPDATE public.rider_order_requests
     SET status = 'expired', responded_at = now()
   WHERE status = 'pending' AND expires_at <= now();
  GET DIAGNOSTICS v_expired = ROW_COUNT;

  FOR o IN
    SELECT id FROM public.online_orders
     WHERE rider_id IS NULL
       AND COALESCE(fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
       AND status IN ('confirmed', 'preparing', 'ready')
       AND created_at > now() - interval '2 hours'
       AND NOT EXISTS (
         SELECT 1 FROM public.rider_order_requests rr
          WHERE rr.online_order_id = online_orders.id
            AND rr.status = 'pending' AND rr.expires_at > now()
       )
  LOOP
    v_res := public.rider_dispatch_try_batch(o.id);
    IF COALESCE((v_res->>'batched')::boolean, false) IS TRUE THEN
      v_batched := v_batched + 1;
    ELSE
      PERFORM public.rider_dispatch_next(o.id);
      v_advanced := v_advanced + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('expired', v_expired, 'advanced', v_advanced, 'batched', v_batched);
END;
$function$;

-- 11) Owner preview uses same tier fallback as dispatch
CREATE OR REPLACE FUNCTION public.preview_rider_call_charge(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD; v_rest RECORD; v_dist numeric := 0; v_tier RECORD;
  v_charge numeric; v_payout numeric; v_surch RECORD; v_balance numeric;
  v_entry_id uuid;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found'); END IF;

  SELECT id, owner_id, latitude, longitude INTO v_rest FROM public.restaurants WHERE id = v_order.restaurant_id;
  IF v_rest.latitude IS NOT NULL AND v_rest.longitude IS NOT NULL AND v_order.customer_lat IS NOT NULL AND v_order.customer_lng IS NOT NULL THEN
    v_dist := COALESCE(public._haversine_km(v_rest.latitude::float8, v_rest.longitude::float8, v_order.customer_lat::float8, v_order.customer_lng::float8), 0);
  ELSE
    v_dist := COALESCE(v_order.distance_km, 0);
  END IF;

  SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist);
  v_charge := COALESCE(v_tier.restaurant_charge, NULLIF(v_order.delivery_charge, 0), NULLIF(v_order.delivery_fee, 0), 35);
  v_payout := COALESCE(v_tier.rider_payout, NULLIF(v_order.rider_payout, 0), 30);
  SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
  v_charge := COALESCE(v_surch.final_charge, v_charge);
  v_payout := COALESCE(v_surch.final_payout, v_payout);

  SELECT id, wallet_balance INTO v_entry_id, v_balance FROM public.entry_users WHERE user_id = v_rest.owner_id;

  RETURN jsonb_build_object(
    'ok', true,
    'distance_km', ROUND(v_dist, 2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout,
    'wallet_balance', COALESCE(v_balance, 0),
    'entry_user_exists', v_entry_id IS NOT NULL,
    'sufficient', COALESCE(v_balance, 0) >= v_charge
  );
END;
$function$;

-- 12) Refund any approved dispatch deduction once on cancel
CREATE OR REPLACE FUNCTION public.refund_entry_wallet_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refund_amount numeric;
BEGIN
  IF NEW.entry_user_id IS NOT NULL
     AND NEW.status = 'cancelled'
     AND OLD.status IS DISTINCT FROM 'cancelled' THEN

    SELECT amount INTO v_refund_amount
      FROM public.entry_wallet_transactions
     WHERE related_order_id = NEW.id
       AND type = 'deduction'
       AND status = 'approved'
     ORDER BY created_at DESC
     LIMIT 1;

    IF COALESCE(v_refund_amount, 0) > 0
       AND NOT EXISTS (
         SELECT 1 FROM public.entry_wallet_transactions
          WHERE related_order_id = NEW.id
            AND type = 'refund'
            AND status = 'approved'
       ) THEN
      UPDATE public.entry_users
         SET wallet_balance = wallet_balance + v_refund_amount,
             updated_at = now()
       WHERE id = NEW.entry_user_id;

      INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
      VALUES (NEW.entry_user_id, v_refund_amount, 'refund', 'approved', 'Refund cancelled order ' || NEW.order_code, NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_entry_order_refund ON public.online_orders;
CREATE TRIGGER trg_entry_order_refund
AFTER UPDATE ON public.online_orders
FOR EACH ROW
EXECUTE FUNCTION public.refund_entry_wallet_on_cancel();

GRANT EXECUTE ON FUNCTION public.prepare_order_for_rider_dispatch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_online_order_to_rider(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rider_dispatch_next(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rider_accept_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_order_to_specific_rider(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preview_rider_call_charge(uuid) TO authenticated;