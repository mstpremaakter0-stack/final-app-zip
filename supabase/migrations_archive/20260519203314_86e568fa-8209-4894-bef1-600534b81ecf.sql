
-- 1. Update before-insert trigger: only compute charge + check balance, do NOT debit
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

    -- Pre-check balance only (no debit). Real debit happens when rider accepts.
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

-- 2. New trigger: debit wallet when rider accepts (rider_id transitions NULL -> set)
CREATE OR REPLACE FUNCTION public.debit_entry_wallet_on_rider_accept()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_charge numeric;
  v_balance numeric;
  v_already_debited boolean := false;
BEGIN
  IF NEW.rider_id IS NOT NULL
     AND (OLD.rider_id IS NULL OR OLD.rider_id IS DISTINCT FROM NEW.rider_id)
     AND NEW.entry_user_id IS NOT NULL
     AND NEW.source = 'entry'::online_order_source
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.status <> 'cancelled'::online_order_status THEN

    -- Skip if already debited for this order
    SELECT EXISTS (
      SELECT 1 FROM public.entry_wallet_transactions
       WHERE related_order_id = NEW.id
         AND type = 'deduction'
         AND status = 'approved'
    ) INTO v_already_debited;

    IF v_already_debited THEN
      RETURN NEW;
    END IF;

    v_charge := COALESCE(NULLIF(NEW.delivery_charge, 0), NULLIF(NEW.delivery_fee, 0), 0);
    IF v_charge <= 0 THEN
      RETURN NEW;
    END IF;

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
    VALUES (NEW.entry_user_id, v_charge, 'deduction', 'approved',
            'Rider accept ' || NEW.order_code, NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_debit_entry_wallet_on_rider_accept ON public.online_orders;
CREATE TRIGGER trg_debit_entry_wallet_on_rider_accept
AFTER UPDATE OF rider_id ON public.online_orders
FOR EACH ROW
EXECUTE FUNCTION public.debit_entry_wallet_on_rider_accept();
