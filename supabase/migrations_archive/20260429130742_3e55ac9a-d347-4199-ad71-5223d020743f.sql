DROP FUNCTION IF EXISTS public.get_customer_order_status(uuid);

CREATE OR REPLACE FUNCTION public.get_customer_order_status(
  _order_id uuid,
  _device_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_items jsonb;
BEGIN
  IF _order_id IS NULL OR length(coalesce(_device_id, '')) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = _order_id;

  IF v_order.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;

  -- Device-bound: only the placing device can read the order via this RPC
  IF v_order.device_id IS DISTINCT FROM _device_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'name', oi.name,
        'price', oi.price,
        'quantity', oi.quantity
      )
      ORDER BY oi.created_at, oi.id
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  RETURN jsonb_build_object(
    'success', true,
    'order', jsonb_build_object(
      'id', v_order.id,
      'restaurant_id', v_order.restaurant_id,
      'status', v_order.status,
      'order_type', v_order.order_type,
      'table_number', v_order.table_number,
      'total', v_order.total,
      'customer_name', v_order.customer_name,
      'pickup_code', v_order.pickup_code,
      'scheduled_at', v_order.scheduled_at,
      'created_at', v_order.created_at,
      'payment_status', v_order.payment_status
    ),
    'items', v_items
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_order_status(uuid, text) TO anon, authenticated;