
DROP POLICY IF EXISTS oor_insert_own_delivered ON public.online_order_reviews;
DROP POLICY IF EXISTS oor_update_own ON public.online_order_reviews;
DROP POLICY IF EXISTS oor_delete_own ON public.online_order_reviews;

-- Allow anyone (incl. anon) to submit one review per delivered order
CREATE POLICY oor_insert_delivered_public
ON public.online_order_reviews
FOR INSERT
TO anon, authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.online_orders o
    WHERE o.id = online_order_reviews.online_order_id
      AND o.status = 'delivered'::online_order_status
  )
);

-- Prevent duplicate reviews per order
CREATE UNIQUE INDEX IF NOT EXISTS online_order_reviews_one_per_order
  ON public.online_order_reviews(online_order_id);
