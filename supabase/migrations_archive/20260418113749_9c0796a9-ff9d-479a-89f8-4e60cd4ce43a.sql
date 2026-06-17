CREATE OR REPLACE FUNCTION public.get_customer_history(
  _restaurant_id uuid,
  _device_id text,
  _phone text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text := NULLIF(regexp_replace(COALESCE(_phone, ''), '[^0-9]', '', 'g'), '');
  v_orders jsonb := '[]'::jsonb;
  v_reviews jsonb := '[]'::jsonb;
BEGIN
  IF _restaurant_id IS NULL OR COALESCE(length(_device_id), 0) < 8 THEN
    RETURN jsonb_build_object('orders', '[]'::jsonb, 'reviews', '[]'::jsonb);
  END IF;

  SELECT COALESCE(jsonb_agg(order_row ORDER BY created_at DESC), '[]'::jsonb)
  INTO v_orders
  FROM (
    SELECT
      o.created_at,
      jsonb_build_object(
        'id', o.id,
        'total', o.total,
        'status', o.status,
        'table_number', o.table_number,
        'created_at', o.created_at,
        'order_items', COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'name', oi.name,
            'quantity', oi.quantity,
            'price', oi.price
          ) ORDER BY oi.created_at ASC)
          FROM public.order_items oi
          WHERE oi.order_id = o.id
        ), '[]'::jsonb)
      ) AS order_row
    FROM public.orders o
    WHERE o.restaurant_id = _restaurant_id
      AND (
        o.device_id = _device_id
        OR (
          v_phone IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.spin_results sr
            WHERE sr.order_id = o.id
              AND regexp_replace(sr.customer_phone, '[^0-9]', '', 'g') = v_phone
          )
        )
      )
    ORDER BY o.created_at DESC
    LIMIT 50
  ) q;

  SELECT COALESCE(jsonb_agg(review_row ORDER BY created_at DESC), '[]'::jsonb)
  INTO v_reviews
  FROM (
    SELECT
      r.created_at,
      jsonb_build_object(
        'id', r.id,
        'order_id', r.order_id,
        'rating', r.rating,
        'comment', r.comment,
        'created_at', r.created_at
      ) AS review_row
    FROM public.customer_reviews r
    WHERE r.restaurant_id = _restaurant_id
      AND (
        r.device_id = _device_id
        OR (
          v_phone IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.orders o
            LEFT JOIN public.spin_results sr ON sr.order_id = o.id
            WHERE o.id = r.order_id
              AND o.restaurant_id = _restaurant_id
              AND regexp_replace(COALESCE(sr.customer_phone, ''), '[^0-9]', '', 'g') = v_phone
          )
        )
      )
    ORDER BY r.created_at DESC
    LIMIT 50
  ) q;

  RETURN jsonb_build_object('orders', v_orders, 'reviews', v_reviews);
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_history(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_history(uuid, text, text) TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone read profile by device" ON public.customer_profiles;
CREATE POLICY "Owner reads restaurant customer profiles"
ON public.customer_profiles
FOR SELECT
USING (owns_restaurant(restaurant_id));

DROP POLICY IF EXISTS "Public view reviews" ON public.customer_reviews;
CREATE POLICY "Owner reads restaurant reviews only"
ON public.customer_reviews
FOR SELECT
USING (owns_restaurant(restaurant_id));

ALTER TABLE public.customer_reviews REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_reviews;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;