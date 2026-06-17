ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS dispatched_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_order_items_dispatched_at
  ON public.order_items (dispatched_at);

DROP POLICY IF EXISTS "Owner update order items dispatch" ON public.order_items;
CREATE POLICY "Owner update order items dispatch"
ON public.order_items
FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_items.order_id
    AND public.owns_restaurant(o.restaurant_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_items.order_id
    AND public.owns_restaurant(o.restaurant_id)
));