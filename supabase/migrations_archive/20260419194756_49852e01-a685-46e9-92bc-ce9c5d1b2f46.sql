-- Update fee calculation trigger to honour per-restaurant override
CREATE OR REPLACE FUNCTION public.process_order_fee()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

  -- Subscription mode: no per-order fee, no credit deduction
  IF v_mode = 'subscription' THEN
    NEW.platform_fee := 0;
    RETURN NEW;
  END IF;

  -- Credit mode: per-restaurant override wins, else platform default
  IF v_restaurant_pct IS NOT NULL THEN
    v_pct := v_restaurant_pct;
  ELSE
    SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
    IF v_pct IS NULL THEN v_pct := 3; END IF;
  END IF;

  v_fee := ROUND((NEW.total * v_pct / 100)::numeric, 2);
  NEW.platform_fee := v_fee;

  -- Skip credit logic if fee is zero (saves a write)
  IF v_fee = 0 THEN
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

  RETURN NEW;
END;
$$;