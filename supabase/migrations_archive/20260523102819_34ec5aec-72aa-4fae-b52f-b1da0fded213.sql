
-- Allow admin to configure how much BDT each green point is worth
ALTER TABLE public.platform_engagement_settings
  ADD COLUMN IF NOT EXISTS green_points_to_bdt numeric NOT NULL DEFAULT 1.0;

-- Track green-point redemption so balance is real
ALTER TABLE public.green_actions
  ADD COLUMN IF NOT EXISTS redeemed_at timestamptz,
  ADD COLUMN IF NOT EXISTS redeemed_order text,
  ADD COLUMN IF NOT EXISTS redeemed_amount integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS green_actions_phone_unredeemed_idx
  ON public.green_actions (phone) WHERE redeemed_at IS NULL;

-- Redeem up to p_max_bdt taka worth of green points for a phone; returns BDT actually applied
CREATE OR REPLACE FUNCTION public.redeem_green_points(p_phone text, p_max_bdt integer, p_order text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rate numeric;
  v_avail integer;
  v_points_needed integer;
  v_amount integer := 0;
  v_used_points integer := 0;
  r RECORD;
BEGIN
  IF p_max_bdt <= 0 OR p_phone IS NULL THEN RETURN 0; END IF;
  SELECT COALESCE(green_points_to_bdt, 1.0) INTO v_rate FROM public.platform_engagement_settings WHERE id = 1;
  IF v_rate IS NULL OR v_rate <= 0 THEN v_rate := 1.0; END IF;

  SELECT COALESCE(SUM(points_awarded), 0) INTO v_avail
  FROM public.green_actions
  WHERE phone = p_phone AND redeemed_at IS NULL AND points_awarded > 0;

  v_points_needed := LEAST(v_avail, CEIL(p_max_bdt / v_rate)::integer);
  IF v_points_needed <= 0 THEN RETURN 0; END IF;

  FOR r IN
    SELECT id, points_awarded FROM public.green_actions
    WHERE phone = p_phone AND redeemed_at IS NULL AND points_awarded > 0
    ORDER BY created_at ASC
  LOOP
    EXIT WHEN v_used_points >= v_points_needed;
    UPDATE public.green_actions
       SET redeemed_at = now(),
           redeemed_order = p_order,
           redeemed_amount = LEAST(r.points_awarded, v_points_needed - v_used_points)
     WHERE id = r.id;
    v_used_points := v_used_points + LEAST(r.points_awarded, v_points_needed - v_used_points);
  END LOOP;

  v_amount := FLOOR(v_used_points * v_rate)::integer;
  RETURN v_amount;
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_green_points(text, integer, text) TO anon, authenticated;

-- Redeem check-in balance: deducts up to p_amount from device balance, returns deducted amount
CREATE OR REPLACE FUNCTION public.redeem_checkin_balance(p_device_id text, p_amount integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bal integer;
  v_use integer;
BEGIN
  IF p_amount <= 0 OR p_device_id IS NULL THEN RETURN 0; END IF;
  SELECT balance INTO v_bal FROM public.customer_checkins WHERE device_id = p_device_id FOR UPDATE;
  IF v_bal IS NULL OR v_bal <= 0 THEN RETURN 0; END IF;
  v_use := LEAST(v_bal, p_amount);
  UPDATE public.customer_checkins
     SET balance = balance - v_use, updated_at = now()
   WHERE device_id = p_device_id;
  RETURN v_use;
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_checkin_balance(text, integer) TO anon, authenticated;
