DROP POLICY IF EXISTS "Anyone insert order item addons" ON public.order_item_addons;
CREATE POLICY "Insert order item addons with valid item" ON public.order_item_addons
  FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.order_items oi WHERE oi.id = order_item_id));