
-- Make the restrictive SELECT policy skip non-entry orders so customers can
-- always read their own newly-inserted public order back (insert + select).
DROP POLICY IF EXISTS "Entry accounts are restricted to their own online orders" ON public.online_orders;

CREATE POLICY "Entry accounts are restricted to their own online orders"
ON public.online_orders
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  -- Public / customer orders (no entry_user_id) are unrestricted by this rule
  entry_user_id IS NULL
  -- Users with no entry account are unrestricted
  OR NOT EXISTS (SELECT 1 FROM public.entry_users eu_scope WHERE eu_scope.user_id = auth.uid())
  -- Otherwise they must own the entry account on the row
  OR entry_user_id IN (SELECT eu.id FROM public.entry_users eu WHERE eu.user_id = auth.uid())
  -- Restaurant owner
  OR public.owns_restaurant(restaurant_id)
  -- Assigned rider
  OR (rider_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.riders r WHERE r.id = online_orders.rider_id AND r.user_id = auth.uid()
  ))
  -- Admins
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'super_admin'::app_role)
);
