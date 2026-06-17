
-- ============================================================
-- 1) assign_online_order_to_rider: tier-aware charge, auto entry-user, wallet debit
-- ============================================================
CREATE OR REPLACE FUNCTION public.assign_online_order_to_rider(p_order_id uuid)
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
  v_dist numeric;
  v_tier RECORD;
  v_charge numeric;
  v_payout numeric;
  v_surch RECORD;
  v_base_payout numeric;
  v_dispatch jsonb;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','order_not_found'); END IF;

  IF v_order.fulfillment_type <> 'delivery' THEN
    RETURN jsonb_build_object('ok',false,'reason','not_delivery','message','এটি ডেলিভারি অর্ডার নয়');
  END IF;
  IF v_order.rider_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok',true,'already_assigned',true);
  END IF;
  IF v_order.status = 'pending' THEN
    RETURN jsonb_build_object('ok',false,'reason','not_confirmed','message','অর্ডার আগে Confirm করুন');
  END IF;
  IF v_order.status NOT IN ('confirmed','preparing','ready') THEN
    RETURN jsonb_build_object('ok',false,'reason','wrong_status','status',v_order.status);
  END IF;

  IF EXISTS (SELECT 1 FROM rider_order_requests
              WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok',true,'already_pending',true,'message','রাইডারকে ইতিমধ্যেই রিকোয়েস্ট পাঠানো হয়েছে');
  END IF;

  SELECT r.id, r.owner_id, r.latitude, r.longitude
    INTO v_rest FROM public.restaurants r WHERE r.id = v_order.restaurant_id;
  IF v_rest.latitude IS NULL OR v_rest.longitude IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','restaurant_no_coords','message','রেস্টুরেন্টের লোকেশন সেট করা নেই');
  END IF;
  v_owner_id := v_rest.owner_id;

  -- Distance restaurant -> customer (rider-pickup leg added later in accept if needed for payout sanity)
  v_dist := COALESCE(public._haversine_km(
              v_rest.latitude::float8, v_rest.longitude::float8,
              v_order.customer_lat::float8, v_order.customer_lng::float8), 0);

  -- Pick tier from super-admin config
  SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist);
  IF v_tier.restaurant_charge IS NULL THEN
    -- fallback to platform_settings formula
    SELECT COALESCE(online_min_delivery_fee, 30), COALESCE(rider_commission_per_order, 30)
      INTO v_charge, v_base_payout FROM public.platform_settings WHERE id = 1;
  ELSE
    v_charge := v_tier.restaurant_charge;
    v_base_payout := v_tier.rider_payout;
  END IF;

  -- Apply night/rain surcharge
  SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_base_payout);
  v_charge := COALESCE(v_surch.final_charge, v_charge);
  v_payout := COALESCE(v_surch.final_payout, v_base_payout);

  -- Ensure entry_user exists for owner (auto-create if first time)
  IF v_order.entry_user_id IS NOT NULL THEN
    v_entry_user_id := v_order.entry_user_id;
  ELSE
    SELECT id INTO v_entry_user_id FROM public.entry_users WHERE user_id = v_owner_id;
    IF v_entry_user_id IS NULL THEN
      INSERT INTO public.entry_users (
        user_id, name, phone, wallet_balance, is_active,
        verification_status, role, trust_score
      )
      SELECT v_owner_id,
             COALESCE(p.full_name, p.phone, 'Owner'),
             p.phone, 0, true, 'approved'::entry_verification_status,
             'shop'::entry_user_role, 100
      FROM public.profiles p WHERE p.id = v_owner_id
      ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
      RETURNING id INTO v_entry_user_id;

      IF v_entry_user_id IS NULL THEN
        -- profile missing — minimal insert
        INSERT INTO public.entry_users (user_id, name, wallet_balance, is_active, verification_status, role)
        VALUES (v_owner_id, 'Owner', 0, true, 'approved'::entry_verification_status, 'shop'::entry_user_role)
        RETURNING id INTO v_entry_user_id;
      END IF;
    END IF;
  END IF;

  -- Wallet debit (only if no prior debit on this order)
  IF v_charge > 0 THEN
    SELECT wallet_balance INTO v_balance FROM public.entry_users WHERE id = v_entry_user_id FOR UPDATE;
    IF COALESCE(v_balance, 0) < v_charge THEN
      RETURN jsonb_build_object(
        'ok', false, 'reason', 'insufficient_wallet',
        'message', format('ওয়ালেট ব্যালেন্স কম (৳%s প্রয়োজন, আছে ৳%s)। রিচার্জ করুন।', v_charge, COALESCE(v_balance,0)),
        'required', v_charge, 'available', COALESCE(v_balance, 0)
      );
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.entry_wallet_transactions
       WHERE related_order_id = v_order.id AND type = 'deduction' AND status = 'approved'
    ) THEN
      UPDATE public.entry_users
         SET wallet_balance = wallet_balance - v_charge, updated_at = now()
       WHERE id = v_entry_user_id;

      INSERT INTO public.entry_wallet_transactions
        (entry_user_id, amount, type, status, note, related_order_id)
      VALUES
        (v_entry_user_id, v_charge, 'deduction', 'approved',
         'Owner-call order ' || v_order.order_code, v_order.id);
    END IF;
  END IF;

  -- Update order with tier values + link to entry user
  UPDATE public.online_orders
     SET entry_user_id = v_entry_user_id,
         source = CASE WHEN source = 'public' THEN 'entry'::online_order_source ELSE source END,
         delivery_charge = v_charge,
         rider_payout = v_payout,
         distance_km = ROUND(v_dist::numeric, 2),
         delivery_fee = CASE WHEN COALESCE(delivery_fee,0) = 0 THEN v_charge ELSE delivery_fee END,
         updated_at = now()
   WHERE id = v_order.id;

  -- Now broadcast to nearest rider
  v_dispatch := public.rider_dispatch_next(p_order_id);

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'entry_user_id', v_entry_user_id,
    'distance_km', ROUND(v_dist::numeric, 2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout,
    'dispatch', v_dispatch,
    'rider_id', v_dispatch->>'rider_id',
    'rider_name', v_dispatch->>'rider_name',
    'no_rider', CASE WHEN (v_dispatch->>'reason') = 'no_rider_available' THEN true ELSE false END
  );
END;
$function$;

-- ============================================================
-- 2) rider_dispatch_next: soft cooldown + radius fallback
-- ============================================================
CREATE OR REPLACE FUNCTION public.rider_dispatch_next(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_rest  RECORD;
  v_pick  RECORD;
  v_nearest numeric;
  v_timeout_sec int;
  v_max_conc int;
  v_max_radius numeric;
  v_radius_tier numeric;
BEGIN
  SELECT id, restaurant_id, rider_id, status, customer_lat, customer_lng, fulfillment_type, created_at
    INTO v_order FROM online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','order_not_found'); END IF;
  IF v_order.rider_id IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'already_assigned',true); END IF;
  IF v_order.fulfillment_type <> 'delivery' THEN RETURN jsonb_build_object('ok',false,'reason','not_delivery'); END IF;
  IF v_order.status = 'pending' THEN
    RETURN jsonb_build_object('ok',false,'reason','not_confirmed','message','অর্ডার আগে Confirm করুন');
  END IF;
  IF v_order.status NOT IN ('confirmed','preparing','ready') THEN
    RETURN jsonb_build_object('ok',false,'reason','wrong_status','status',v_order.status);
  END IF;
  IF EXISTS (SELECT 1 FROM rider_order_requests WHERE online_order_id = p_order_id AND status = 'pending' AND expires_at > now()) THEN
    RETURN jsonb_build_object('ok',true,'already_pending',true);
  END IF;

  SELECT id, latitude, longitude INTO v_rest FROM restaurants WHERE id = v_order.restaurant_id;
  IF v_rest.latitude IS NULL OR v_rest.longitude IS NULL THEN
    RETURN jsonb_build_object('ok',false,'reason','restaurant_no_coords');
  END IF;

  SELECT COALESCE(rider_request_timeout_sec, 30),
         COALESCE(rider_max_concurrent, 2),
         COALESCE(max_delivery_radius_km, 10)
    INTO v_timeout_sec, v_max_conc, v_max_radius
    FROM platform_settings WHERE id = 1;

  -- Tiered expansion: 3, 6, 10, max_radius, 999 (final wide fallback)
  FOR v_radius_tier IN
    SELECT DISTINCT t FROM unnest(ARRAY[
      LEAST(3.0, v_max_radius),
      LEAST(6.0, v_max_radius),
      LEAST(10.0, v_max_radius),
      v_max_radius,
      999.0
    ]) AS t ORDER BY t
  LOOP
    WITH already AS (
      SELECT DISTINCT rider_id FROM rider_order_requests WHERE online_order_id = p_order_id
    ),
    active_counts AS (
      SELECT rider_id, count(*) cnt FROM online_orders
       WHERE status IN ('ready','picked_up','on_the_way') AND rider_id IS NOT NULL
       GROUP BY rider_id
    ),
    recent_deliv AS (
      SELECT rider_id, max(delivered_at) as last_at FROM online_orders
       WHERE status = 'delivered' AND delivered_at IS NOT NULL
         AND delivered_at > now() - interval '5 minutes'
         AND rider_id IS NOT NULL
       GROUP BY rider_id
    ),
    eligible AS (
      SELECT r.id, r.user_id, r.name, r.rating,
             (r.accepted_count + r.rejected_count + r.expired_count) AS total_req,
             r.accepted_count,
             public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                  v_rest.latitude::float8, v_rest.longitude::float8) AS dist_km,
             CASE WHEN rd.rider_id IS NOT NULL THEN 1 ELSE 0 END AS cooldown_penalty
        FROM riders r
        LEFT JOIN active_counts ac ON ac.rider_id = r.id
        LEFT JOIN recent_deliv rd ON rd.rider_id = r.id
       WHERE r.is_online = true AND r.is_active = true
         AND r.verification_status = 'approved'
         AND r.current_lat IS NOT NULL AND r.current_lng IS NOT NULL
         AND COALESCE(r.last_ping_at, r.location_updated_at, now()) > now() - interval '90 seconds'
         AND COALESCE(r.wallet_balance, 0) >= 0
         AND r.id NOT IN (SELECT rider_id FROM already)
         AND COALESCE(ac.cnt, 0) < COALESCE(r.max_concurrent, v_max_conc)
         AND public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                  v_rest.latitude::float8, v_rest.longitude::float8) <= v_radius_tier
    )
    SELECT id, user_id, name, dist_km
      INTO v_pick
      FROM eligible
     ORDER BY
       cooldown_penalty ASC,
       floor(dist_km)::int ASC,
       rating DESC,
       (CASE WHEN total_req = 0 THEN 1.0
             ELSE accepted_count::numeric / total_req::numeric END) DESC,
       dist_km ASC
     LIMIT 1;

    IF v_pick.id IS NOT NULL THEN EXIT; END IF;
  END LOOP;

  IF v_pick.id IS NULL THEN
    -- compute nearest rider distance (for owner suggest_manual UI)
    SELECT MIN(public._haversine_km(r.current_lat::float8, r.current_lng::float8,
                                    v_rest.latitude::float8, v_rest.longitude::float8))
      INTO v_nearest
      FROM riders r
     WHERE r.is_online = true AND r.is_active = true
       AND r.verification_status = 'approved'
       AND r.current_lat IS NOT NULL;
    RETURN jsonb_build_object(
      'ok', false, 'reason', 'no_rider_available',
      'nearest_rider_distance', v_nearest,
      'suggest_manual', true,
      'message', CASE WHEN v_nearest IS NULL
                      THEN 'কোনো অনলাইন রাইডার নেই'
                      ELSE format('কাছাকাছি রাইডার নেই (নিকটতম ~%s কিমি)। নিজে assign করুন।', ROUND(v_nearest,1)) END
    );
  END IF;

  INSERT INTO rider_order_requests (online_order_id, rider_id, status, distance_km, sent_at, expires_at)
  VALUES (p_order_id, v_pick.id, 'pending', v_pick.dist_km,
          now(), now() + (v_timeout_sec || ' seconds')::interval);

  RETURN jsonb_build_object('ok',true,'rider_id',v_pick.id,'rider_name',v_pick.name,'dist_km',v_pick.dist_km);
END;
$function$;

-- ============================================================
-- 3) rider_accept_request: respect pre-set tier values
-- ============================================================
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
  v_payout numeric; v_active_cnt int; v_last_deliv timestamptz; v_surch RECORD;
  v_base_payout numeric; v_tier RECORD;
  v_eligible_cnt int;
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

  -- Soft cooldown: only block if other eligible riders exist
  SELECT max(delivered_at) INTO v_last_deliv FROM online_orders
   WHERE rider_id = v_rider.id AND status = 'delivered' AND delivered_at IS NOT NULL;
  IF v_last_deliv IS NOT NULL AND v_last_deliv > now() - interval '5 minutes' THEN
    SELECT count(*) INTO v_eligible_cnt FROM rider_order_requests
     WHERE online_order_id = v_order.id AND status = 'pending' AND rider_id <> v_rider.id;
    IF v_eligible_cnt > 0 THEN
      RETURN jsonb_build_object('ok',false,'reason','cooldown',
        'message','শেষ ডেলিভারির পর ৫ মিনিট অপেক্ষা করুন',
        'wait_seconds', extract(epoch from (v_last_deliv + interval '5 minutes' - now()))::int);
    END IF;
    -- only candidate → allow through
  END IF;

  SELECT COALESCE(rider_max_concurrent,2),
         COALESCE(pricing_first_km,3),
         COALESCE(pricing_first_km_flat_fee,40),
         COALESCE(pricing_per_km_after,15),
         COALESCE(online_min_delivery_fee,30),
         COALESCE(rider_commission_per_order,30)
    INTO v_max_conc, v_first_km, v_first_fee, v_per_km, v_min_fee, v_base_payout
    FROM platform_settings WHERE id = 1;

  SELECT count(*) INTO v_active_cnt FROM online_orders
   WHERE rider_id = v_rider.id AND status IN ('ready','picked_up','on_the_way');
  IF v_active_cnt >= COALESCE(v_rider.max_concurrent, v_max_conc) THEN
    RETURN jsonb_build_object('ok',false,'reason','at_capacity',
      'message', format('সর্বোচ্চ %sটি একসাথে accept করা যাবে', COALESCE(v_rider.max_concurrent, v_max_conc)));
  END IF;

  SELECT id, latitude, longitude INTO v_rest FROM restaurants WHERE id = v_order.restaurant_id;
  v_dist_r2rest := COALESCE(public._haversine_km(v_rider.current_lat::float8, v_rider.current_lng::float8,
                                                 v_rest.latitude::float8, v_rest.longitude::float8), 0);
  v_dist_rest2cust := COALESCE(public._haversine_km(v_rest.latitude::float8, v_rest.longitude::float8,
                                                    v_order.customer_lat::float8, v_order.customer_lng::float8), 0);
  v_total_km := v_dist_r2rest + v_dist_rest2cust;

  -- Prefer pre-set tier values from assign_online_order_to_rider
  IF COALESCE(v_order.delivery_charge, 0) > 0 AND COALESCE(v_order.rider_payout, 0) > 0 THEN
    v_charge := v_order.delivery_charge;
    v_payout := v_order.rider_payout;
  ELSE
    -- Tier-based fresh calc using rest→customer distance
    SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist_rest2cust);
    IF v_tier.restaurant_charge IS NOT NULL THEN
      v_charge := v_tier.restaurant_charge;
      v_payout := v_tier.rider_payout;
    ELSE
      -- last-resort formula
      v_charge := v_first_fee + GREATEST(0, v_total_km - v_first_km) * v_per_km;
      IF v_charge < v_min_fee THEN v_charge := v_min_fee; END IF;
      v_charge := round(v_charge::numeric, 0);
      v_payout := v_base_payout;
    END IF;
    SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
    v_charge := COALESCE(v_surch.final_charge, v_charge);
    v_payout := COALESCE(v_surch.final_payout, v_payout);
  END IF;

  UPDATE rider_order_requests SET status = 'accepted', responded_at = now() WHERE id = p_request_id;

  UPDATE online_orders SET
    rider_id = v_rider.id,
    rider_assigned_at = now(),
    distance_km = COALESCE(distance_km, round(v_total_km::numeric, 2)),
    delivery_charge = v_charge,
    rider_payout = v_payout,
    delivery_fee = COALESCE(NULLIF(delivery_fee,0), v_charge)
   WHERE id = v_order.id;

  UPDATE rider_order_requests
     SET status = 'expired', responded_at = now()
   WHERE online_order_id = v_order.id AND id <> p_request_id AND status = 'pending';

  RETURN jsonb_build_object(
    'ok', true,
    'order_id', v_order.id,
    'distance_km', round(v_total_km::numeric, 2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout
  );
END;
$function$;

-- ============================================================
-- 4) Refund trigger generalisation
-- ============================================================
CREATE OR REPLACE FUNCTION public.refund_entry_wallet_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.entry_user_id IS NOT NULL
     AND NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled'
     AND COALESCE(NEW.delivery_charge,0) > 0 THEN
    -- Only refund if we actually debited (avoid double-refund)
    IF EXISTS (
      SELECT 1 FROM public.entry_wallet_transactions
       WHERE related_order_id = NEW.id AND type = 'deduction' AND status = 'approved'
    ) AND NOT EXISTS (
      SELECT 1 FROM public.entry_wallet_transactions
       WHERE related_order_id = NEW.id AND type = 'refund' AND status = 'approved'
    ) THEN
      UPDATE public.entry_users
         SET wallet_balance = wallet_balance + NEW.delivery_charge, updated_at = now()
       WHERE id = NEW.entry_user_id;
      INSERT INTO public.entry_wallet_transactions
        (entry_user_id, amount, type, status, note, related_order_id)
      VALUES (NEW.entry_user_id, NEW.delivery_charge, 'refund', 'approved',
              'Refund cancelled order ' || NEW.order_code, NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

-- ============================================================
-- 5) Auto re-dispatch on reject/expire
-- ============================================================
CREATE OR REPLACE FUNCTION public.trg_redispatch_on_reject()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order_rider uuid;
  v_status text;
BEGIN
  IF OLD.status = 'pending' AND NEW.status IN ('rejected','expired') THEN
    SELECT rider_id, status INTO v_order_rider, v_status
      FROM public.online_orders WHERE id = NEW.online_order_id;
    IF v_order_rider IS NULL AND v_status IN ('confirmed','preparing','ready') THEN
      PERFORM public.rider_dispatch_next(NEW.online_order_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_redispatch_on_reject ON public.rider_order_requests;
CREATE TRIGGER trg_redispatch_on_reject
AFTER UPDATE ON public.rider_order_requests
FOR EACH ROW EXECUTE FUNCTION public.trg_redispatch_on_reject();

-- Ensure preview RPC exposed
CREATE OR REPLACE FUNCTION public.preview_rider_call_charge(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD; v_rest RECORD; v_dist numeric; v_tier RECORD;
  v_charge numeric; v_payout numeric; v_surch RECORD; v_balance numeric;
  v_entry_id uuid;
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','order_not_found'); END IF;
  SELECT id, owner_id, latitude, longitude INTO v_rest FROM public.restaurants WHERE id = v_order.restaurant_id;
  v_dist := COALESCE(public._haversine_km(v_rest.latitude::float8, v_rest.longitude::float8,
                                          v_order.customer_lat::float8, v_order.customer_lng::float8), 0);
  SELECT * INTO v_tier FROM public.pick_delivery_tier(v_dist);
  v_charge := COALESCE(v_tier.restaurant_charge, 30);
  v_payout := COALESCE(v_tier.rider_payout, 25);
  SELECT * INTO v_surch FROM public.compute_delivery_surcharges(v_charge, v_payout);
  v_charge := COALESCE(v_surch.final_charge, v_charge);
  v_payout := COALESCE(v_surch.final_payout, v_payout);

  SELECT id, wallet_balance INTO v_entry_id, v_balance FROM public.entry_users WHERE user_id = v_rest.owner_id;
  RETURN jsonb_build_object(
    'ok', true,
    'distance_km', ROUND(v_dist,2),
    'delivery_charge', v_charge,
    'rider_payout', v_payout,
    'wallet_balance', COALESCE(v_balance, 0),
    'sufficient', COALESCE(v_balance,0) >= v_charge
  );
END;
$function$;
