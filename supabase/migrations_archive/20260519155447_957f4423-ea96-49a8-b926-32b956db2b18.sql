DROP POLICY IF EXISTS "Authenticated users are restricted to their own online orders" ON public.online_orders;

CREATE POLICY "Entry accounts are restricted to their own online orders"
ON public.online_orders
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  NOT EXISTS (
    SELECT 1
    FROM public.entry_users eu_scope
    WHERE eu_scope.user_id = auth.uid()
  )
  OR entry_user_id IN (
    SELECT eu.id
    FROM public.entry_users eu
    WHERE eu.user_id = auth.uid()
  )
  OR public.owns_restaurant(restaurant_id)
  OR (
    rider_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.riders r
      WHERE r.id = online_orders.rider_id
        AND r.user_id = auth.uid()
    )
  )
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);