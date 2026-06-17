-- 1. Add columns to orders table
DO $$ BEGIN
  CREATE TYPE public.order_type AS ENUM ('dine_in', 'pre_order_dinein', 'pre_order_takeaway');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_method AS ENUM ('cash_at_restaurant', 'bkash', 'nagad');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM ('not_required', 'pending', 'paid_pending_verify', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_type public.order_type NOT NULL DEFAULT 'dine_in',
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS pickup_code text,
  ADD COLUMN IF NOT EXISTS customer_phone text,
  ADD COLUMN IF NOT EXISTS payment_method public.payment_method NOT NULL DEFAULT 'cash_at_restaurant',
  ADD COLUMN IF NOT EXISTS payment_status public.payment_status NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS payment_trx_id text,
  ADD COLUMN IF NOT EXISTS payment_sender_number text,
  ADD COLUMN IF NOT EXISTS picked_up_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS orders_pickup_code_unique
  ON public.orders (pickup_code) WHERE pickup_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS orders_scheduled_at_idx
  ON public.orders (restaurant_id, scheduled_at)
  WHERE scheduled_at IS NOT NULL;

-- 2. Add fields to restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS bkash_number text,
  ADD COLUMN IF NOT EXISTS nagad_number text,
  ADD COLUMN IF NOT EXISTS preorder_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS preorder_lead_minutes integer NOT NULL DEFAULT 30;

-- 3. Pickup code generator
CREATE OR REPLACE FUNCTION public.generate_pickup_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_exists boolean;
  v_attempts int := 0;
BEGIN
  LOOP
    v_code := lpad(floor(random() * 1000000)::text, 6, '0');
    SELECT EXISTS(SELECT 1 FROM public.orders WHERE pickup_code = v_code) INTO v_exists;
    EXIT WHEN NOT v_exists OR v_attempts > 20;
    v_attempts := v_attempts + 1;
  END LOOP;
  RETURN v_code;
END;
$$;

-- 4. Trigger to auto-assign pickup_code for takeaway pre-orders
CREATE OR REPLACE FUNCTION public.set_preorder_pickup_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.order_type = 'pre_order_takeaway' AND NEW.pickup_code IS NULL THEN
    NEW.pickup_code := public.generate_pickup_code();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_pickup_code ON public.orders;
CREATE TRIGGER trg_set_pickup_code
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_preorder_pickup_code();

-- 5. Owner verify pre-order payment
CREATE OR REPLACE FUNCTION public.verify_preorder_payment(
  _order_id uuid,
  _approve boolean,
  _note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF NOT owns_restaurant(v_order.restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;
  IF v_order.payment_status NOT IN ('paid_pending_verify', 'pending') THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_state');
  END IF;

  IF _approve THEN
    UPDATE public.orders
      SET payment_status = 'verified',
          status = CASE WHEN status = 'pending' THEN 'pending'::order_status ELSE status END
      WHERE id = _order_id;
  ELSE
    UPDATE public.orders
      SET payment_status = 'rejected',
          status = 'cancelled'::order_status
      WHERE id = _order_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 6. Mark pre-order picked up (by owner/staff)
CREATE OR REPLACE FUNCTION public.mark_order_picked_up(_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;
  IF NOT owns_restaurant(v_order.restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  UPDATE public.orders
    SET picked_up_at = now(),
        status = 'served'::order_status,
        served_at = COALESCE(served_at, now())
    WHERE id = _order_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 7. Lookup pre-order by pickup code (public — for staff scanner)
CREATE OR REPLACE FUNCTION public.lookup_pickup_order(_slug text, _pickup_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant public.restaurants;
  v_order public.orders;
  v_items jsonb;
BEGIN
  SELECT * INTO v_restaurant FROM public.restaurants WHERE slug = _slug;
  IF v_restaurant IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'restaurant_not_found');
  END IF;

  SELECT * INTO v_order FROM public.orders
    WHERE restaurant_id = v_restaurant.id
      AND pickup_code = _pickup_code
      AND order_type = 'pre_order_takeaway'
    LIMIT 1;
  IF v_order IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_code');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'name', name, 'quantity', quantity, 'price', price
  )), '[]'::jsonb) INTO v_items
  FROM public.order_items WHERE order_id = v_order.id;

  RETURN jsonb_build_object(
    'success', true,
    'order', jsonb_build_object(
      'id', v_order.id,
      'customer_name', v_order.customer_name,
      'customer_phone', v_order.customer_phone,
      'total', v_order.total,
      'status', v_order.status,
      'payment_status', v_order.payment_status,
      'payment_method', v_order.payment_method,
      'scheduled_at', v_order.scheduled_at,
      'picked_up_at', v_order.picked_up_at,
      'pickup_code', v_order.pickup_code,
      'items', v_items
    )
  );
END;
$$;
