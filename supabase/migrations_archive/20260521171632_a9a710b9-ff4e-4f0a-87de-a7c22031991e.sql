
CREATE OR REPLACE FUNCTION public.process_order_refund(
  _order_id uuid,
  _reason text DEFAULT 'cancelled'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  o RECORD;
  refund_percent int := 0;
  refund_amount numeric := 0;
  refund_method text;
BEGIN
  SELECT * INTO o FROM online_orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  IF o.refund_status IN ('refunded','partially_refunded') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_refunded');
  END IF;

  IF o.status IN ('pending') THEN
    refund_percent := 100;
  ELSIF o.status IN ('confirmed','preparing') THEN
    refund_percent := 75;
  ELSIF o.status IN ('ready','picked_up','on_the_way') THEN
    refund_percent := 50;
  ELSIF o.status = 'delivered' AND _reason IN ('wrong_item','damaged','missing') THEN
    refund_percent := 100;
  ELSE
    refund_percent := 0;
  END IF;

  refund_amount := ROUND((o.total * refund_percent / 100.0)::numeric, 2);

  IF o.payment_method = 'cod' THEN
    refund_method := CASE WHEN o.payment_received THEN 'wallet_credit' ELSE 'none_required' END;
  ELSE
    refund_method := 'original_method';
  END IF;

  -- Optional: credit wallet if wallet_transactions table exists
  IF refund_amount > 0 AND o.user_id IS NOT NULL THEN
    BEGIN
      EXECUTE format('INSERT INTO wallet_transactions(user_id, amount, type, reference_type, reference_id, description) VALUES (%L, %s, %L, %L, %L, %L)',
        o.user_id, refund_amount, 'credit', 'refund', o.id,
        'Order #'||o.order_code||' refund ('||refund_percent||'%)');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  UPDATE online_orders
  SET refund_status = CASE WHEN refund_percent = 100 THEN 'refunded'
                           WHEN refund_percent > 0 THEN 'partially_refunded'
                           ELSE 'denied' END,
      cancelled_at = COALESCE(cancelled_at, now()),
      status = CASE WHEN o.status NOT IN ('delivered') THEN 'cancelled'::online_order_status ELSE o.status END
  WHERE id = _order_id;

  IF _reason = 'wrong_item' AND o.status = 'delivered' THEN
    BEGIN
      EXECUTE format('INSERT INTO online_promo_codes(code, discount_amount, discount_type, max_uses, expires_at, customer_phone, restaurant_id, is_active) VALUES (%L, 50, %L, 1, now()+interval ''30 days'', %L, %L, true)',
        'WRONG'||substr(o.order_code, GREATEST(length(o.order_code)-3, 1)),
        'flat', o.customer_phone, o.restaurant_id);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'refund_percent', refund_percent,
    'refund_amount', refund_amount,
    'refund_method', refund_method,
    'reason_used', _reason
  );
END;
$$;
