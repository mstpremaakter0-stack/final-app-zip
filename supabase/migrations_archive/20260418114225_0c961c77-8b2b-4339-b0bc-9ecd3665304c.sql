-- Replace customer_reviews INSERT policy: the existing one's EXISTS subquery
-- on `orders` fails for anonymous customers because they lack SELECT permission
-- on the orders table, blocking all review submissions.
-- Move the order/restaurant validation into a SECURITY DEFINER helper function.

CREATE OR REPLACE FUNCTION public.order_belongs_to_restaurant(_order_id uuid, _restaurant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders
    WHERE id = _order_id AND restaurant_id = _restaurant_id
  );
$$;

REVOKE ALL ON FUNCTION public.order_belongs_to_restaurant(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.order_belongs_to_restaurant(uuid, uuid) TO anon, authenticated;

DROP POLICY IF EXISTS "Insert valid review" ON public.customer_reviews;
CREATE POLICY "Insert valid review"
ON public.customer_reviews
FOR INSERT
WITH CHECK (
  length(device_id) >= 8
  AND rating BETWEEN 1 AND 5
  AND public.order_belongs_to_restaurant(order_id, restaurant_id)
);