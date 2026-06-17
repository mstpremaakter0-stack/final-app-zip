-- 1. Re-enable credit blocking on order create
CREATE OR REPLACE FUNCTION public.process_order_fee()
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
BEGIN
  SELECT billing_mode, platform_fee_percent
    INTO v_mode, v_restaurant_pct
    FROM public.restaurants WHERE id = NEW.restaurant_id;

  IF v_mode = 'subscription' THEN
    NEW.platform_fee := 0;
    RETURN NEW;
  END IF;

  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  v_fee := ROUND((COALESCE(NEW.total, 0) * v_pct / 100)::numeric, 2);
  NEW.platform_fee := v_fee;

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  -- Block order if already exhausted
  IF v_balance <= -1 * v_neg_limit THEN
    RAISE EXCEPTION 'RESTAURANT_CREDIT_EXHAUSTED' USING ERRCODE = 'P0001';
  END IF;

  IF v_fee > 0 THEN
    UPDATE public.restaurant_credits
      SET balance = balance - v_fee, updated_at = now()
      WHERE restaurant_id = NEW.restaurant_id;
  END IF;

  RETURN NEW;
END;
$$;

-- 2. Block reservations when exhausted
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

  IF v_mode = 'subscription' THEN
    RETURN NEW;
  END IF;

  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  v_base := COALESCE(NEW.advance_amount, 0);
  IF v_base <= 0 THEN v_base := 100; END IF;
  v_fee := ROUND((v_base * v_pct / 100)::numeric, 2);

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id FOR UPDATE;

  IF v_balance <= -1 * v_neg_limit THEN
    RAISE EXCEPTION 'RESTAURANT_CREDIT_EXHAUSTED' USING ERRCODE = 'P0001';
  END IF;

  IF v_fee > 0 THEN
    UPDATE public.restaurant_credits
      SET balance = balance - v_fee, updated_at = now()
      WHERE restaurant_id = NEW.restaurant_id;

    INSERT INTO public.credit_transactions (restaurant_id, type, amount, status, admin_note, approved_at)
    VALUES (NEW.restaurant_id, 'fee', -v_fee, 'approved', 'Reservation fee', now());
  END IF;

  RETURN NEW;
END;
$$;

-- 3. Block POS sales when exhausted
CREATE OR REPLACE FUNCTION public.check_pos_sale_credit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_balance numeric;
  v_neg_limit numeric;
  v_mode text;
BEGIN
  SELECT billing_mode INTO v_mode FROM public.restaurants WHERE id = NEW.restaurant_id;
  IF v_mode <> 'credit' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.restaurant_credits (restaurant_id, balance, negative_limit)
  VALUES (NEW.restaurant_id, 0, 0)
  ON CONFLICT (restaurant_id) DO NOTHING;

  SELECT balance, negative_limit INTO v_balance, v_neg_limit
  FROM public.restaurant_credits WHERE restaurant_id = NEW.restaurant_id;

  IF v_balance <= -1 * v_neg_limit THEN
    RAISE EXCEPTION 'RESTAURANT_CREDIT_EXHAUSTED' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_pos_sale_credit ON public.pos_sales;
CREATE TRIGGER trg_check_pos_sale_credit
  BEFORE INSERT ON public.pos_sales
  FOR EACH ROW EXECUTE FUNCTION public.check_pos_sale_credit();

-- 4. Add optional recipient email + email tracking on credit_transactions
ALTER TABLE public.credit_transactions
  ADD COLUMN IF NOT EXISTS recipient_email text,
  ADD COLUMN IF NOT EXISTS email_sent_at timestamptz;
