
-- 1. New columns
ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS wallet_hold numeric NOT NULL DEFAULT 0;

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS customer_eta_notified_stage smallint NOT NULL DEFAULT 0;

-- 2. Enum extension
ALTER TYPE public.entry_txn_type ADD VALUE IF NOT EXISTS 'hold';
ALTER TYPE public.entry_txn_type ADD VALUE IF NOT EXISTS 'hold_release';

-- 3. Update prepare_entry_order_before_insert to hold balance
CREATE OR REPLACE FUNCTION public.prepare_entry_order_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tier RECORD;
  v_charge numeric;
  v_payout numeric;
  v_entry public.entry_users%ROWTYPE;
  v_available numeric;
BEGIN
  IF NEW.source = 'entry'::online_order_source
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.entry_user_id IS NOT NULL THEN

    SELECT * INTO v_entry
      FROM public.entry_users
     WHERE id = NEW.entry_user_id
     FOR UPDATE;

    IF NOT FOUND OR v_entry.is_active IS NOT TRUE OR v_entry.verification_status <> 'approved'::entry_verification_status THEN
      RAISE EXCEPTION 'Entry account approved না হলে order entry করা যাবে না';
    END IF;

    SELECT * INTO v_tier FROM public.pick_delivery_tier(COALESCE(NEW.distance_km, 0));
    v_charge := COALESCE(v_tier.restaurant_charge, NULLIF(NEW.delivery_charge, 0), NULLIF(NEW.delivery_fee, 0), 0);
    v_payout := COALESCE(v_tier.rider_payout, NULLIF(NEW.rider_payout, 0), 0);

    IF v_charge <= 0 THEN
      SELECT COALESCE(online_min_delivery_fee, 35), COALESCE(rider_commission_per_order, 30)
        INTO v_charge, v_payout FROM public.platform_settings WHERE id = 1;
    END IF;

    NEW.delivery_charge := v_charge;
    NEW.rider_payout := v_payout;
    IF NEW.delivery_fee IS NULL OR NEW.delivery_fee = 0 THEN
      NEW.delivery_fee := v_charge;
    END IF;

    v_available := COALESCE(v_entry.wallet_balance, 0) - COALESCE(v_entry.wallet_hold, 0);
    IF v_available < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম (৳% প্রয়োজন, available ৳%)। রিচার্জ করুন।', v_charge, v_available;
    END IF;

    UPDATE public.entry_users
       SET wallet_hold = COALESCE(wallet_hold, 0) + v_charge,
           updated_at = now()
     WHERE id = NEW.entry_user_id;

    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (NEW.entry_user_id, v_charge, 'hold'::entry_txn_type, 'approved'::entry_txn_status,
            'Order hold (pending rider)', NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Update debit_entry_wallet_on_rider_accept: release hold + deduct
CREATE OR REPLACE FUNCTION public.debit_entry_wallet_on_rider_accept()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_charge numeric;
  v_balance numeric;
  v_hold numeric;
  v_entry_user_id uuid;
  v_owner_id uuid;
  v_already_debited boolean := false;
  v_held numeric := 0;
BEGIN
  IF NEW.rider_id IS NOT NULL
     AND (OLD.rider_id IS NULL OR OLD.rider_id IS DISTINCT FROM NEW.rider_id)
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.status <> 'cancelled'::online_order_status THEN

    v_entry_user_id := NEW.entry_user_id;
    IF v_entry_user_id IS NULL AND NEW.restaurant_id IS NOT NULL THEN
      SELECT owner_id INTO v_owner_id FROM public.restaurants WHERE id = NEW.restaurant_id;
      IF v_owner_id IS NOT NULL THEN
        SELECT id INTO v_entry_user_id FROM public.entry_users WHERE user_id = v_owner_id;
        IF v_entry_user_id IS NULL THEN
          INSERT INTO public.entry_users (user_id, name, phone, wallet_balance, is_active, verification_status, role, trust_score)
          SELECT v_owner_id,
                 COALESCE(p.full_name, p.phone, 'Owner'),
                 p.phone, 0, true,
                 'approved'::entry_verification_status,
                 'shop'::entry_user_role, 100
            FROM public.profiles p
           WHERE p.id = v_owner_id
          ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
          RETURNING id INTO v_entry_user_id;
        END IF;
      END IF;
    END IF;

    IF v_entry_user_id IS NULL THEN RETURN NEW; END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.entry_wallet_transactions
       WHERE related_order_id = NEW.id
         AND type = 'deduction'
         AND status = 'approved'
    ) INTO v_already_debited;
    IF v_already_debited THEN RETURN NEW; END IF;

    v_charge := COALESCE(NULLIF(NEW.delivery_charge, 0), NULLIF(NEW.delivery_fee, 0), 0);
    IF v_charge <= 0 THEN RETURN NEW; END IF;

    SELECT wallet_balance, COALESCE(wallet_hold, 0)
      INTO v_balance, v_hold
      FROM public.entry_users
     WHERE id = v_entry_user_id
     FOR UPDATE;

    IF COALESCE(v_balance, 0) < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম (৳% প্রয়োজন, আছে ৳%)। রিচার্জ করুন।', v_charge, COALESCE(v_balance, 0);
    END IF;

    -- Check if a hold exists for this order, release it
    SELECT COALESCE(SUM(amount), 0) INTO v_held
      FROM public.entry_wallet_transactions
     WHERE related_order_id = NEW.id
       AND type = 'hold'
       AND status = 'approved';

    UPDATE public.entry_users
       SET wallet_balance = wallet_balance - v_charge,
           wallet_hold = GREATEST(0, COALESCE(wallet_hold, 0) - LEAST(v_held, v_charge)),
           updated_at = now()
     WHERE id = v_entry_user_id;

    UPDATE public.online_orders
       SET entry_user_id = v_entry_user_id
     WHERE id = NEW.id AND entry_user_id IS NULL;

    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (v_entry_user_id, v_charge, 'deduction'::entry_txn_type, 'approved'::entry_txn_status,
            'Rider accept ' || NEW.order_code, NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

-- 5. Update refund_entry_wallet_on_cancel: also release hold if no deduction yet
CREATE OR REPLACE FUNCTION public.refund_entry_wallet_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refund_amount numeric;
  v_held numeric;
BEGIN
  IF NEW.entry_user_id IS NOT NULL
     AND NEW.status = 'cancelled'::online_order_status
     AND OLD.status IS DISTINCT FROM 'cancelled'::online_order_status THEN

    -- Path A: rider already accepted => refund the deduction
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
      VALUES (NEW.entry_user_id, v_refund_amount, 'refund'::entry_txn_type, 'approved'::entry_txn_status,
              'Refund cancelled order ' || NEW.order_code, NEW.id);
    END IF;

    -- Path B: release any outstanding hold (rider hadn't accepted)
    SELECT COALESCE(SUM(amount), 0) INTO v_held
      FROM public.entry_wallet_transactions
     WHERE related_order_id = NEW.id
       AND type = 'hold'
       AND status = 'approved';

    IF v_held > 0
       AND NOT EXISTS (
         SELECT 1 FROM public.entry_wallet_transactions
          WHERE related_order_id = NEW.id
            AND type = 'hold_release'
            AND status = 'approved'
       ) THEN
      UPDATE public.entry_users
         SET wallet_hold = GREATEST(0, COALESCE(wallet_hold, 0) - v_held),
             updated_at = now()
       WHERE id = NEW.entry_user_id;

      INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
      VALUES (NEW.entry_user_id, v_held, 'hold_release'::entry_txn_type, 'approved'::entry_txn_status,
              'Hold released (cancelled) ' || NEW.order_code, NEW.id);
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
