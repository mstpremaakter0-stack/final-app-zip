-- ============================================
-- 1. HAPPY HOUR PRICING
-- ============================================

-- Add global happy hour settings to platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS happy_hour_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS happy_hour_start time NOT NULL DEFAULT '15:00',
  ADD COLUMN IF NOT EXISTS happy_hour_end time NOT NULL DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS happy_hour_discount_percent numeric NOT NULL DEFAULT 10;

-- Add per-restaurant override columns
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS happy_hour_override boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS happy_hour_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS happy_hour_start time NOT NULL DEFAULT '15:00',
  ADD COLUMN IF NOT EXISTS happy_hour_end time NOT NULL DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS happy_hour_discount_percent numeric NOT NULL DEFAULT 10;

-- Function: get currently active happy hour discount % for a restaurant (uses Asia/Dhaka tz)
CREATE OR REPLACE FUNCTION public.get_active_happy_hour(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_now_t time;
  v_use_override boolean;
  v_enabled boolean;
  v_start time;
  v_end time;
  v_pct numeric;
BEGIN
  v_now_t := (now() AT TIME ZONE 'Asia/Dhaka')::time;

  SELECT happy_hour_override INTO v_use_override
    FROM public.restaurants WHERE id = _restaurant_id;

  IF v_use_override THEN
    SELECT happy_hour_enabled, happy_hour_start, happy_hour_end, happy_hour_discount_percent
      INTO v_enabled, v_start, v_end, v_pct
      FROM public.restaurants WHERE id = _restaurant_id;
  ELSE
    SELECT happy_hour_enabled, happy_hour_start, happy_hour_end, happy_hour_discount_percent
      INTO v_enabled, v_start, v_end, v_pct
      FROM public.platform_settings WHERE id = 1;
  END IF;

  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('active', false, 'discount_percent', 0);
  END IF;

  -- Handle wrap-around (e.g. 22:00 → 02:00)
  IF v_start <= v_end THEN
    IF v_now_t >= v_start AND v_now_t < v_end THEN
      RETURN jsonb_build_object('active', true, 'discount_percent', v_pct, 'start', v_start, 'end', v_end);
    END IF;
  ELSE
    IF v_now_t >= v_start OR v_now_t < v_end THEN
      RETURN jsonb_build_object('active', true, 'discount_percent', v_pct, 'start', v_start, 'end', v_end);
    END IF;
  END IF;

  RETURN jsonb_build_object('active', false, 'discount_percent', 0, 'start', v_start, 'end', v_end);
END;
$$;

-- ============================================
-- 2. LOYALTY POINTS (Global Wallet)
-- ============================================

-- Loyalty config in platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS loyalty_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS loyalty_earn_percent numeric NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS loyalty_min_redeem_points integer NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS loyalty_max_redeem_percent numeric NOT NULL DEFAULT 50;

-- Customer wallets (one row per phone, global across restaurants)
CREATE TABLE IF NOT EXISTS public.customer_wallets (
  phone text PRIMARY KEY,
  pin_hash text NOT NULL,
  points_balance integer NOT NULL DEFAULT 0,
  total_earned integer NOT NULL DEFAULT 0,
  total_redeemed integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_wallets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin view all wallets"
  ON public.customer_wallets FOR SELECT
  USING (is_super_admin());

CREATE POLICY "Block direct wallet writes"
  ON public.customer_wallets FOR INSERT WITH CHECK (false);
CREATE POLICY "Block direct wallet updates"
  ON public.customer_wallets FOR UPDATE USING (false);

-- Loyalty transactions log
CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('earn','redeem','adjust')),
  points integer NOT NULL,
  balance_after integer NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_phone ON public.loyalty_transactions(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_tx_restaurant ON public.loyalty_transactions(restaurant_id, created_at DESC);

ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin view all loyalty tx"
  ON public.loyalty_transactions FOR SELECT
  USING (is_super_admin());

CREATE POLICY "Owner view restaurant loyalty tx"
  ON public.loyalty_transactions FOR SELECT
  USING (restaurant_id IS NOT NULL AND owns_restaurant(restaurant_id));

CREATE POLICY "Block direct loyalty tx writes"
  ON public.loyalty_transactions FOR INSERT WITH CHECK (false);

-- Add loyalty fields to orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS loyalty_phone text,
  ADD COLUMN IF NOT EXISTS loyalty_points_redeemed integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_discount_amount numeric NOT NULL DEFAULT 0;

-- ============================================
-- RPC: Register or login (phone + PIN)
-- ============================================
CREATE OR REPLACE FUNCTION public.loyalty_register_or_login(_phone text, _pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  IF _pin IS NULL OR length(_pin) <> 4 OR _pin !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
  END IF;

  v_pin_hash := encode(digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone;

  IF v_wallet IS NULL THEN
    INSERT INTO public.customer_wallets (phone, pin_hash)
    VALUES (v_phone, v_pin_hash)
    RETURNING * INTO v_wallet;
    RETURN jsonb_build_object('success', true, 'is_new', true,
      'phone', v_wallet.phone, 'points_balance', v_wallet.points_balance);
  END IF;

  IF v_wallet.pin_hash <> v_pin_hash THEN
    RETURN jsonb_build_object('success', false, 'error', 'wrong_pin');
  END IF;

  RETURN jsonb_build_object('success', true, 'is_new', false,
    'phone', v_wallet.phone, 'points_balance', v_wallet.points_balance,
    'total_earned', v_wallet.total_earned, 'total_redeemed', v_wallet.total_redeemed);
END;
$$;

-- ============================================
-- RPC: Calculate max redeemable for a phone+order_total
-- ============================================
CREATE OR REPLACE FUNCTION public.loyalty_check_redeem(_phone text, _pin text, _order_total numeric)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
  v_min_redeem int;
  v_max_pct numeric;
  v_enabled boolean;
  v_max_by_order int;
  v_max_redeemable int;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_pin_hash := encode(digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT loyalty_enabled, loyalty_min_redeem_points, loyalty_max_redeem_percent
    INTO v_enabled, v_min_redeem, v_max_pct FROM public.platform_settings WHERE id = 1;

  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'loyalty_disabled');
  END IF;

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone AND pin_hash = v_pin_hash;
  IF v_wallet IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  v_max_by_order := FLOOR(_order_total * v_max_pct / 100)::int;
  v_max_redeemable := LEAST(v_wallet.points_balance, v_max_by_order);

  RETURN jsonb_build_object(
    'success', true,
    'points_balance', v_wallet.points_balance,
    'min_redeem', v_min_redeem,
    'max_redeemable', v_max_redeemable,
    'can_redeem', v_wallet.points_balance >= v_min_redeem AND v_max_redeemable >= v_min_redeem
  );
END;
$$;

-- ============================================
-- RPC: Apply redeem to an order (called during placeOrder)
-- ============================================
CREATE OR REPLACE FUNCTION public.loyalty_apply_redeem(_order_id uuid, _phone text, _pin text, _points int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text;
  v_pin_hash text;
  v_wallet public.customer_wallets;
  v_order public.orders;
  v_min int;
  v_max_pct numeric;
  v_enabled boolean;
  v_new_balance int;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  v_pin_hash := encode(digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT loyalty_enabled, loyalty_min_redeem_points, loyalty_max_redeem_percent
    INTO v_enabled, v_min, v_max_pct FROM public.platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'loyalty_disabled');
  END IF;

  SELECT * INTO v_wallet FROM public.customer_wallets WHERE phone = v_phone AND pin_hash = v_pin_hash;
  IF v_wallet IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF v_order.loyalty_points_redeemed > 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_redeemed');
  END IF;

  IF _points < v_min OR _points > v_wallet.points_balance THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_points');
  END IF;
  IF _points > FLOOR((v_order.total + _points) * v_max_pct / 100)::int THEN
    RETURN jsonb_build_object('success', false, 'error', 'exceeds_max_percent');
  END IF;

  v_new_balance := v_wallet.points_balance - _points;
  UPDATE public.customer_wallets
    SET points_balance = v_new_balance,
        total_redeemed = total_redeemed + _points,
        updated_at = now()
    WHERE phone = v_phone;

  UPDATE public.orders
    SET loyalty_phone = v_phone,
        loyalty_points_redeemed = _points,
        loyalty_discount_amount = _points
    WHERE id = _order_id;

  INSERT INTO public.loyalty_transactions (phone, restaurant_id, order_id, type, points, balance_after, note)
  VALUES (v_phone, v_order.restaurant_id, _order_id, 'redeem', -_points, v_new_balance, 'Redeemed at checkout');

  RETURN jsonb_build_object('success', true, 'points_balance', v_new_balance);
END;
$$;

-- ============================================
-- Trigger: auto-earn 2% on every non-cancelled order with loyalty_phone set
-- Fires on INSERT (after order creation)
-- ============================================
CREATE OR REPLACE FUNCTION public.loyalty_earn_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_enabled boolean;
  v_pct numeric;
  v_points int;
  v_new_balance int;
  v_eligible_amount numeric;
BEGIN
  IF NEW.loyalty_phone IS NULL OR NEW.status = 'cancelled' THEN
    RETURN NEW;
  END IF;

  SELECT loyalty_enabled, loyalty_earn_percent INTO v_enabled, v_pct
    FROM public.platform_settings WHERE id = 1;
  IF NOT COALESCE(v_enabled, false) THEN
    RETURN NEW;
  END IF;

  -- Earn on net amount (after redeem discount)
  v_eligible_amount := NEW.total;
  v_points := FLOOR(v_eligible_amount * v_pct / 100)::int;
  IF v_points <= 0 THEN
    RETURN NEW;
  END IF;

  -- Wallet must exist (created during checkout via RPC)
  IF NOT EXISTS (SELECT 1 FROM public.customer_wallets WHERE phone = NEW.loyalty_phone) THEN
    RETURN NEW;
  END IF;

  UPDATE public.customer_wallets
    SET points_balance = points_balance + v_points,
        total_earned = total_earned + v_points,
        updated_at = now()
    WHERE phone = NEW.loyalty_phone
    RETURNING points_balance INTO v_new_balance;

  INSERT INTO public.loyalty_transactions (phone, restaurant_id, order_id, type, points, balance_after, note)
  VALUES (NEW.loyalty_phone, NEW.restaurant_id, NEW.id, 'earn', v_points, v_new_balance,
          'Earned ' || v_pct || '% from order ৳' || NEW.total);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_earn_on_order ON public.orders;
CREATE TRIGGER trg_loyalty_earn_on_order
  AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.loyalty_earn_on_order();

-- Ensure pgcrypto for digest()
CREATE EXTENSION IF NOT EXISTS pgcrypto;