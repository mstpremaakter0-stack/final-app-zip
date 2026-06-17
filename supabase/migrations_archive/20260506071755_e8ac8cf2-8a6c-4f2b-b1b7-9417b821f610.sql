-- Order denormalization: snapshot menu item image at order time
-- name + price already snapshotted; adding image so order history pages
-- don't need to join menu_items just to show pictures, and receipts stay
-- correct even after the menu item is deleted or changes its image.

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS image text;

-- Update RPC to accept and persist image
CREATE OR REPLACE FUNCTION public.place_customer_order(
  _payload jsonb,
  _items jsonb,
  _addons jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_restaurant_id uuid;
  v_item jsonb;
  v_item_id uuid;
  v_addon jsonb;
BEGIN
  v_restaurant_id := (_payload->>'restaurant_id')::uuid;
  v_order_id := COALESCE((_payload->>'id')::uuid, gen_random_uuid());

  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'restaurant_id required');
  END IF;
  IF jsonb_array_length(_items) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'no items');
  END IF;

  INSERT INTO public.orders (
    id, restaurant_id, customer_name, customer_phone, table_number, table_id,
    device_id, total, status, order_type, pickup_code,
    loyalty_phone, loyalty_points_redeemed, loyalty_discount_amount,
    loyalty_offer_id, loyalty_offer_discount,
    tip_amount, tip_staff_id
  ) VALUES (
    v_order_id,
    v_restaurant_id,
    _payload->>'customer_name',
    _payload->>'customer_phone',
    NULLIF(_payload->>'table_number','')::int,
    NULLIF(_payload->>'table_id','')::uuid,
    _payload->>'device_id',
    (_payload->>'total')::numeric,
    COALESCE((_payload->>'status')::order_status, 'pending'::order_status),
    COALESCE((_payload->>'order_type')::order_type, 'dine_in'::order_type),
    _payload->>'pickup_code',
    _payload->>'loyalty_phone',
    COALESCE((_payload->>'loyalty_points_redeemed')::int, 0),
    COALESCE((_payload->>'loyalty_discount_amount')::numeric, 0),
    NULLIF(_payload->>'loyalty_offer_id','')::uuid,
    COALESCE((_payload->>'loyalty_offer_discount')::numeric, 0),
    COALESCE((_payload->>'tip_amount')::numeric, 0),
    NULLIF(_payload->>'tip_staff_id','')::uuid
  );

  FOR v_item IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    v_item_id := COALESCE((v_item->>'id')::uuid, gen_random_uuid());
    INSERT INTO public.order_items (id, order_id, menu_item_id, name, price, quantity, image)
    VALUES (
      v_item_id,
      v_order_id,
      NULLIF(v_item->>'menu_item_id','')::uuid,
      v_item->>'name',
      (v_item->>'price')::numeric,
      (v_item->>'quantity')::int,
      NULLIF(v_item->>'image','')
    );
  END LOOP;

  IF jsonb_array_length(_addons) > 0 THEN
    FOR v_addon IN SELECT * FROM jsonb_array_elements(_addons)
    LOOP
      INSERT INTO public.order_item_addons (order_item_id, addon_option_id, name, extra_price, note)
      VALUES (
        (v_addon->>'order_item_id')::uuid,
        NULLIF(v_addon->>'addon_option_id','')::uuid,
        v_addon->>'name',
        COALESCE((v_addon->>'extra_price')::numeric, 0),
        v_addon->>'note'
      );
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'pickup_code', _payload->>'pickup_code'
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.place_customer_order(jsonb, jsonb, jsonb) TO anon, authenticated;