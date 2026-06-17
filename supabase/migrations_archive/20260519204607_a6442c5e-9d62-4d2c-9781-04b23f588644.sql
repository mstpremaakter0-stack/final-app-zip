
CREATE OR REPLACE FUNCTION public.debit_entry_wallet_on_rider_accept()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_charge numeric;
  v_balance numeric;
  v_entry_user_id uuid;
  v_owner_id uuid;
  v_already_debited boolean := false;
BEGIN
  IF NEW.rider_id IS NOT NULL
     AND (OLD.rider_id IS NULL OR OLD.rider_id IS DISTINCT FROM NEW.rider_id)
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery')
     AND NEW.status <> 'cancelled'::online_order_status THEN

    -- Resolve entry_user_id: prefer order's own, otherwise restaurant owner's entry_user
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

    IF v_entry_user_id IS NULL THEN
      RETURN NEW;
    END IF;

    -- Skip if already debited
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
     WHERE id = v_entry_user_id
     FOR UPDATE;

    IF COALESCE(v_balance, 0) < v_charge THEN
      RAISE EXCEPTION 'ওয়ালেট ব্যালেন্স কম (৳% প্রয়োজন, আছে ৳%)। রিচার্জ করুন।', v_charge, COALESCE(v_balance, 0);
    END IF;

    UPDATE public.entry_users
       SET wallet_balance = wallet_balance - v_charge,
           updated_at = now()
     WHERE id = v_entry_user_id;

    -- Persist resolved entry_user_id on order so refund/ledger queries work
    UPDATE public.online_orders
       SET entry_user_id = v_entry_user_id
     WHERE id = NEW.id AND entry_user_id IS NULL;

    INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
    VALUES (v_entry_user_id, v_charge, 'deduction', 'approved',
            'Rider accept ' || NEW.order_code, NEW.id);
  END IF;

  RETURN NEW;
END;
$function$;
