-- Allow restaurant owners to view rider order requests for their orders
DROP POLICY IF EXISTS "ror_owner_select" ON public.rider_order_requests;
CREATE POLICY "ror_owner_select" ON public.rider_order_requests FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.online_orders oo
    JOIN public.restaurants r ON r.id = oo.restaurant_id
    WHERE oo.id = rider_order_requests.online_order_id
      AND r.owner_id = auth.uid()
  )
);

-- Allow owners to read public rider profile fields for assignment dialog
-- (riders policy "Public reads approved riders" already covers active+approved, 
--  but we also want online/offline + location for active riders to owners regardless of restaurant binding)
-- No change needed — existing public policy suffices.