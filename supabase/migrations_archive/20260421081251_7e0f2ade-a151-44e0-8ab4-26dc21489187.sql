
CREATE OR REPLACE FUNCTION public.place_preorder(_payload jsonb, _items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_pickup_code text;
  v_restaurant_id uuid;
  v_item jsonb;
BEGIN
  v_restaurant_id := (_payload->>'restaurant_id')::uuid;
  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'restaurant_id required');
  END IF;

  v_order_id := COALESCE((_payload->>'id')::uuid, gen_random_uuid());
  v_pickup_code := _payload->>'pickup_code';

  INSERT INTO public.orders (
    id,
    restaurant_id,
    customer_name,
    customer_phone,
    table_number,
    total,
    status,
    device_id,
    order_type,
    scheduled_at,
    payment_method,
    payment_status,
    payment_trx_id,
    payment_sender_number,
    pickup_code
  ) VALUES (
    v_order_id,
    v_restaurant_id,
    COALESCE(_payload->>'customer_name', 'Guest'),
    _payload->>'customer_phone',
    COALESCE((_payload->>'table_number')::int, 0),
    COALESCE((_payload->>'total')::numeric, 0),
    'pending',
    _payload->>'device_id',
    COALESCE((_payload->>'order_type')::order_type, 'pre_order_takeaway'::order_type),
    (_payload->>'scheduled_at')::timestamptz,
    COALESCE((_payload->>'payment_method')::payment_method, 'bkash'::payment_method),
    COALESCE((_payload->>'payment_status')::payment_status, 'paid_pending_verify'::payment_status),
    _payload->>'payment_trx_id',
    _payload->>'payment_sender_number',
    v_pickup_code
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    INSERT INTO public.order_items (order_id, menu_item_id, name, price, quantity)
    VALUES (
      v_order_id,
      NULLIF(v_item->>'menu_item_id','')::uuid,
      v_item->>'name',
      (v_item->>'price')::numeric,
      (v_item->>'quantity')::int
    );
  END LOOP;

  RETURN jsonb_build_object('success', true, 'order_id', v_order_id, 'pickup_code', v_pickup_code);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.place_preorder(jsonb, jsonb) TO anon, authenticated;
