
-- Break mutual recursion between riders and online_orders RLS policies
CREATE OR REPLACE FUNCTION public.owner_has_rider_assigned(_rider_id uuid, _owner uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM online_orders o
    JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.rider_id = _rider_id
      AND r.owner_id = _owner
  );
$$;

DROP POLICY IF EXISTS "riders_self_owner_admin_read" ON public.riders;

CREATE POLICY "riders_self_owner_admin_read"
ON public.riders
FOR SELECT
USING (
  has_role(auth.uid(), 'super_admin'::app_role)
  OR user_id = auth.uid()
  OR public.owner_has_rider_assigned(id, auth.uid())
);
