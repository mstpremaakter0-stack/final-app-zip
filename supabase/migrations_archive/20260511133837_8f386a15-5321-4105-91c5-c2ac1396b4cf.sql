
-- Trigger: deduct platform fee credits when a reservation is created (credit mode only).
-- Fee is calculated as platform_fee_percent of the advance_amount. Subscription mode = no fee.
CREATE OR REPLACE FUNCTION public.process_reservation_fee()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_fee numeric;
  v_pct numeric;
  v_balance numeric;
  v_neg_limit numeric;
  v_mode text;
  v_restaurant_pct numeric;
  v_base numeric;
BEGIN
  SELECT billing_mode, platform_fee_percent
    INTO v_mode, v_restaurant_pct
    FROM public.restaurants WHERE id = NEW.restaurant_id;

  -- Subscription mode = always free
  IF v_mode = 'subscription' THEN
    RETURN NEW;
  END IF;

  -- Resolve fee %: per-restaurant override else platform default
  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  -- Base = advance_amount; if 0, charge fee on flat 100 BDT equivalent so every booking costs something
  v_base := COALESCE(NEW.advance_amount, 0);
  IF v_base <= 0 THEN
    v_base := 100;
  END IF;

  v_fee := ROUND((v_base * v_pct / 100)::numeric, 2);

  IF v_fee <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  IF (v_balance - v_fee) < (-1 * v_neg_limit) THEN
    RAISE EXCEPTION 'RESTAURANT_CREDIT_EXHAUSTED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.restaurant_credits
    SET balance = balance - v_fee, updated_at = now()
    WHERE restaurant_id = NEW.restaurant_id;

  INSERT INTO public.credit_transactions (restaurant_id, type, amount, status, admin_note, approved_at)
  VALUES (NEW.restaurant_id, 'fee', -v_fee, 'approved', 'Reservation fee', now());

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_process_reservation_fee ON public.reservations;
CREATE TRIGGER trg_process_reservation_fee
  BEFORE INSERT ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.process_reservation_fee();
