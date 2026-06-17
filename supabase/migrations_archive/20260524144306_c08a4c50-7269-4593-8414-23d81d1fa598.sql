-- Drop the broken policy that allowed any logged-in user to see all orders where entry_user_id IS NULL
DROP POLICY IF EXISTS "Entry accounts are restricted to their own online orders" ON public.online_orders;

-- Drop the duplicate/loose select policies; we'll keep one tight one
DROP POLICY IF EXISTS "Entry user sees own orders" ON public.online_orders;
DROP POLICY IF EXISTS "Customer sees own online orders" ON public.online_orders;
DROP POLICY IF EXISTS "Rider sees own assigned orders" ON public.online_orders;
DROP POLICY IF EXISTS "oo_select_customer_owner_rider_admin" ON public.online_orders;

-- Single canonical SELECT policy: customer (by user_id), restaurant owner, assigned rider, entry user, admin
CREATE POLICY "online_orders_select_authorized"
ON public.online_orders
FOR SELECT
USING (
  -- Customer: only their own orders
  (user_id IS NOT NULL AND user_id = auth.uid())
  OR
  -- Restaurant owner of this order
  (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = online_orders.restaurant_id AND r.owner_id = auth.uid()))
  OR
  -- Rider assigned to this order
  (rider_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.riders rd WHERE rd.id = online_orders.rider_id AND rd.user_id = auth.uid()))
  OR
  -- Entry user who placed the order
  (entry_user_id IS NOT NULL AND entry_user_id IN (SELECT eu.id FROM public.entry_users eu WHERE eu.user_id = auth.uid()))
  OR
  -- Admins
  has_role(auth.uid(), 'admin'::app_role)
  OR
  has_role(auth.uid(), 'super_admin'::app_role)
);