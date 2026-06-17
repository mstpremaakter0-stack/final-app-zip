-- 1. Add expires_at to blacklist
ALTER TABLE public.customer_spin_blacklist
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

-- 2. Update process_spin to ignore expired blacklist & allow phone-less anon spin
CREATE OR REPLACE FUNCTION public.process_spin(_order_id uuid, _phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_restaurant_id uuid;
  v_win_rate numeric;
  v_enabled boolean;
  v_existing_win uuid;
  v_existing_spin uuid;
  v_blacklisted boolean;
  v_roll numeric;
  v_total_weight int;
  v_pick int;
  v_running int := 0;
  v_prize public.prize_templates;
  v_result_id uuid;
  v_phone text;
  v_is_anon boolean := false;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');

  -- Allow anon identifier (starts with "anon" prefix from frontend) — skip phone validation & blacklist
  IF length(v_phone) < 10 AND _phone NOT LIKE 'anon%' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  IF _phone LIKE 'anon%' THEN
    v_is_anon := true;
    v_phone := _phone;
  END IF;

  SELECT restaurant_id INTO v_restaurant_id FROM public.orders WHERE id = _order_id;
  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;

  SELECT spin_win_rate, spin_enabled INTO v_win_rate, v_enabled
    FROM public.restaurants WHERE id = v_restaurant_id;
  IF NOT COALESCE(v_enabled, true) THEN
    RETURN jsonb_build_object('success', false, 'error', 'spin_disabled');
  END IF;

  -- One spin per order — strict
  SELECT id INTO v_existing_spin FROM public.spin_results WHERE order_id = _order_id LIMIT 1;
  IF v_existing_spin IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_spun');
  END IF;

  -- Lifetime once-per-phone (skip for anon)
  IF NOT v_is_anon THEN
    SELECT id INTO v_existing_win FROM public.spin_results
      WHERE customer_phone = v_phone AND status IN ('won','pending_verify','verified','redeemed')
      LIMIT 1;
    IF v_existing_win IS NOT NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'already_won');
    END IF;

    -- Active blacklist check (expired entries ignored)
    SELECT EXISTS(
      SELECT 1 FROM public.customer_spin_blacklist
      WHERE phone = v_phone AND (expires_at IS NULL OR expires_at > now())
    ) INTO v_blacklisted;
    IF v_blacklisted THEN
      RETURN jsonb_build_object('success', false, 'error', 'blacklisted');
    END IF;
  END IF;

  v_roll := random() * 100;
  IF v_roll > COALESCE(v_win_rate, 1.5) THEN
    SELECT * INTO v_prize FROM public.prize_templates
      WHERE is_active = true AND type = 'empty'
        AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id)
      ORDER BY random() LIMIT 1;

    INSERT INTO public.spin_results
      (restaurant_id, order_id, customer_phone, prize_template_id, prize_label, prize_type, prize_value, status)
    VALUES
      (v_restaurant_id, _order_id, v_phone, v_prize.id,
       COALESCE(v_prize.label,'Better luck next time'), 'empty', 0, 'lost')
    RETURNING id INTO v_result_id;

    RETURN jsonb_build_object('success', true, 'won', false, 'result_id', v_result_id,
      'prize_label', COALESCE(v_prize.label,'Better luck next time'));
  END IF;

  SELECT COALESCE(SUM(weight),0) INTO v_total_weight
    FROM public.prize_templates
    WHERE is_active = true AND type <> 'empty'
      AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id);

  IF v_total_weight <= 0 THEN
    INSERT INTO public.spin_results
      (restaurant_id, order_id, customer_phone, prize_label, prize_type, prize_value, status)
    VALUES
      (v_restaurant_id, _order_id, v_phone, 'Better luck next time', 'empty', 0, 'lost')
    RETURNING id INTO v_result_id;
    RETURN jsonb_build_object('success', true, 'won', false, 'result_id', v_result_id,
      'prize_label', 'Better luck next time');
  END IF;

  v_pick := floor(random() * v_total_weight)::int + 1;
  FOR v_prize IN
    SELECT * FROM public.prize_templates
    WHERE is_active = true AND type <> 'empty'
      AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id)
    ORDER BY id
  LOOP
    v_running := v_running + v_prize.weight;
    IF v_pick <= v_running THEN EXIT; END IF;
  END LOOP;

  INSERT INTO public.spin_results
    (restaurant_id, order_id, customer_phone, prize_template_id, prize_label, prize_type, prize_value, status)
  VALUES
    (v_restaurant_id, _order_id, v_phone, v_prize.id, v_prize.label, v_prize.type, v_prize.value, 'won')
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object('success', true, 'won', true, 'result_id', v_result_id,
    'prize_label', v_prize.label, 'prize_type', v_prize.type, 'prize_value', v_prize.value);
END;
$function$;

-- 3. Admin RPC to verify/reject with optional blacklist duration
CREATE OR REPLACE FUNCTION public.verify_spin_claim(
  _result_id uuid,
  _approve boolean,
  _blacklist_days int DEFAULT NULL,
  _note text DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.spin_results;
  v_expires timestamptz;
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO v_row FROM public.spin_results WHERE id = _result_id;
  IF v_row IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_found'); END IF;

  IF _approve THEN
    UPDATE public.spin_results
      SET status = 'verified', verified_by = auth.uid(), verified_at = now(), admin_note = _note
      WHERE id = _result_id;
  ELSE
    UPDATE public.spin_results
      SET status = 'rejected', verified_by = auth.uid(), verified_at = now(), admin_note = _note
      WHERE id = _result_id;
    -- Optional blacklist with expiry
    IF _blacklist_days IS NOT NULL AND _blacklist_days > 0 AND v_row.customer_phone NOT LIKE 'anon%' THEN
      v_expires := now() + (_blacklist_days || ' days')::interval;
      INSERT INTO public.customer_spin_blacklist (phone, blacklisted_by, reason, expires_at)
      VALUES (v_row.customer_phone, auth.uid(), COALESCE(_note, 'Rules violated'), v_expires)
      ON CONFLICT (phone) DO UPDATE
        SET expires_at = EXCLUDED.expires_at,
            reason = EXCLUDED.reason,
            blacklisted_by = EXCLUDED.blacklisted_by,
            created_at = now();
    END IF;
  END IF;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), CASE WHEN _approve THEN 'spin_verify' ELSE 'spin_reject' END,
            'spin_result', _result_id,
            jsonb_build_object('blacklist_days', _blacklist_days, 'note', _note));

  RETURN jsonb_build_object('success', true);
END;
$function$;

-- 4. Trigger: when a spin is verified, auto-create a special "Spin Reward" order so owner sees notification
CREATE OR REPLACE FUNCTION public.create_spin_reward_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_table_num int;
  v_table_id uuid;
  v_reward_order_id uuid;
  v_phone_display text;
BEGIN
  -- Only fire when transitioning to 'verified'
  IF NEW.status = 'verified' AND (OLD.status IS DISTINCT FROM 'verified') THEN
    -- Get table info from original order
    SELECT table_number, table_id INTO v_table_num, v_table_id
    FROM public.orders WHERE id = NEW.order_id;

    v_phone_display := CASE
      WHEN NEW.customer_phone LIKE 'anon%' THEN 'Anonymous'
      ELSE '•••' || RIGHT(NEW.customer_phone, 3)
    END;

    -- Insert reward order (skip platform fee trigger by setting platform_fee directly handled by trigger)
    -- We need to bypass credit deduction for reward orders — total = 0
    INSERT INTO public.orders
      (restaurant_id, table_id, table_number, customer_name, total, status)
    VALUES
      (NEW.restaurant_id, v_table_id, COALESCE(v_table_num, 0),
       '🎁 Spin Winner (' || v_phone_display || ')', 0, 'pending')
    RETURNING id INTO v_reward_order_id;

    INSERT INTO public.order_items (order_id, name, price, quantity)
    VALUES (v_reward_order_id, '🎁 ' || NEW.prize_label, 0, 1);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_spin_verified_create_order ON public.spin_results;
CREATE TRIGGER trg_spin_verified_create_order
  AFTER UPDATE ON public.spin_results
  FOR EACH ROW EXECUTE FUNCTION public.create_spin_reward_order();