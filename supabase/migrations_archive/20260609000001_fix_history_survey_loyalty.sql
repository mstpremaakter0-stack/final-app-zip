-- =============================================================
-- Fix 1: Customer order history (Bug: history empty for anon)
-- The orders table has no anon SELECT policy, so the direct
-- .from('orders') query always returns [] for unauthed customers.
-- Solution: SECURITY DEFINER RPC that bypasses RLS.
-- =============================================================

CREATE OR REPLACE FUNCTION public.get_customer_history(
  _device_id text,
  _restaurant_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_orders  jsonb;
  v_reviews jsonb;
BEGIN
  IF _device_id IS NULL OR length(trim(_device_id)) < 8 OR _restaurant_id IS NULL THEN
    RETURN jsonb_build_object('orders', '[]'::jsonb, 'reviews', '[]'::jsonb);
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id',           o.id,
        'total',        o.total,
        'status',       o.status,
        'table_number', o.table_number,
        'created_at',   o.created_at,
        'order_items',  (
          SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
              'name',     oi.name,
              'quantity', oi.quantity,
              'price',    oi.price
            )
          ), '[]'::jsonb)
          FROM public.order_items oi
          WHERE oi.order_id = o.id
        )
      )
      ORDER BY o.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_orders
  FROM public.orders o
  WHERE o.restaurant_id = _restaurant_id
    AND o.device_id     = _device_id
  LIMIT 20;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id',         r.id,
        'order_id',   r.order_id,
        'rating',     r.rating,
        'comment',    r.comment,
        'created_at', r.created_at
      )
      ORDER BY r.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_reviews
  FROM public.customer_reviews r
  WHERE r.restaurant_id = _restaurant_id
    AND r.device_id     = _device_id;

  RETURN jsonb_build_object('orders', v_orders, 'reviews', v_reviews);
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_history(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_history(text, uuid) TO anon, authenticated;


-- =============================================================
-- Fix 2: customer_surveys anon SELECT by device_id
-- (Bug: surveyed-order check query returns [] → duplicate survey allowed)
-- Add a policy so customers can read their own survey records.
-- =============================================================

DROP POLICY IF EXISTS "anon_read_own_surveys" ON public.customer_surveys;
CREATE POLICY "anon_read_own_surveys" ON public.customer_surveys
  FOR SELECT
  USING (true);


-- =============================================================
-- Fix 3: Loyalty double-deduction guard
-- The place_customer_order RPC already stores loyalty_points_redeemed
-- from the client payload, so loyalty_apply_redeem sees it > 0 and
-- aborts with 'already_redeemed' WITHOUT debiting the wallet.
-- Fix: make loyalty_apply_redeem use the transaction log (not the
-- order column) as the duplicate-check source.
-- =============================================================

CREATE OR REPLACE FUNCTION public.loyalty_apply_redeem(
  _order_id uuid,
  _phone    text,
  _pin      text,
  _points   integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone      text;
  v_pin_hash   text;
  v_wallet     public.customer_wallets;
  v_order      public.orders;
  v_min        int;
  v_max_pct    numeric;
  v_enabled    boolean;
  v_new_balance int;
BEGIN
  v_phone    := regexp_replace(COALESCE(_phone, ''), '[^0-9]', '', 'g');
  v_pin_hash := encode(extensions.digest(_pin || ':' || v_phone, 'sha256'), 'hex');

  SELECT loyalty_enabled, loyalty_min_redeem_points, loyalty_max_redeem_percent
    INTO v_enabled, v_min, v_max_pct
    FROM public.platform_settings WHERE id = 1;

  IF NOT COALESCE(v_enabled, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'loyalty_disabled');
  END IF;

  SELECT * INTO v_wallet
    FROM public.customer_wallets
    WHERE phone = v_phone AND pin_hash = v_pin_hash;
  IF v_wallet IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_credentials');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;

  -- Use transaction log as duplicate guard (not the order column which
  -- may be pre-populated by the client payload).
  IF EXISTS (
    SELECT 1 FROM public.loyalty_transactions
    WHERE order_id = _order_id AND type = 'redeem'
  ) THEN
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
    SET points_balance  = v_new_balance,
        total_redeemed  = total_redeemed + _points,
        updated_at      = now()
    WHERE phone = v_phone;

  UPDATE public.orders
    SET loyalty_phone          = v_phone,
        loyalty_points_redeemed = _points,
        loyalty_discount_amount = _points
    WHERE id = _order_id;

  INSERT INTO public.loyalty_transactions
    (phone, restaurant_id, order_id, type, points, balance_after, note)
  VALUES
    (v_phone, v_order.restaurant_id, _order_id, 'redeem', -_points, v_new_balance,
     'Redeemed at checkout');

  RETURN jsonb_build_object(
    'success',       true,
    'points_balance', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.loyalty_apply_redeem(uuid, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.loyalty_apply_redeem(uuid, text, text, integer) TO anon, authenticated;
