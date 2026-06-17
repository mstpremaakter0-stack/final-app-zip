
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS billing_mode TEXT NOT NULL DEFAULT 'subscription'
  CHECK (billing_mode IN ('subscription', 'credit'));

-- Update order fee trigger to respect billing_mode
CREATE OR REPLACE FUNCTION public.process_order_fee()
RETURNS trigger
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
BEGIN
  SELECT billing_mode INTO v_mode FROM public.restaurants WHERE id = NEW.restaurant_id;

  -- Subscription mode: no per-order fee, no credit deduction
  IF v_mode = 'subscription' THEN
    NEW.platform_fee := 0;
    RETURN NEW;
  END IF;

  -- Credit mode: keep existing fee logic
  SELECT fee_percent INTO v_pct FROM public.platform_settings WHERE id = 1;
  IF v_pct IS NULL THEN v_pct := 3; END IF;

  v_fee := ROUND((NEW.total * v_pct / 100)::numeric, 2);
  NEW.platform_fee := v_fee;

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

-- Skip credit_transactions log when fee is 0 (subscription mode)
CREATE OR REPLACE FUNCTION public.log_order_fee_tx()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.platform_fee > 0 THEN
    INSERT INTO public.credit_transactions (restaurant_id, amount, type, status, order_id, approved_at)
    VALUES (NEW.restaurant_id, -1 * NEW.platform_fee, 'fee', 'approved', NEW.id, now());
  END IF;
  RETURN NEW;
END;
$$;

-- RPC to switch billing mode (super admin only)
CREATE OR REPLACE FUNCTION public.set_billing_mode(_restaurant_id UUID, _mode TEXT)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admin');
  END IF;
  IF _mode NOT IN ('subscription', 'credit') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid mode');
  END IF;

  UPDATE public.restaurants SET billing_mode = _mode WHERE id = _restaurant_id;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'set_billing_mode', 'restaurant', _restaurant_id,
          jsonb_build_object('mode', _mode));

  RETURN jsonb_build_object('success', true);
END;
$$;
