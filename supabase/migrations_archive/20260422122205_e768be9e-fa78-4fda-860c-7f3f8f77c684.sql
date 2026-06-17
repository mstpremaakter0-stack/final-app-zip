-- Fix cross-tenant leak: staff currently can read ALL restaurants' private data
-- (owner phone, payment numbers, alert contacts, etc.) via is_staff_user() check.
-- Replace with a scoped policy so each staff member sees only their own restaurant.

DROP POLICY IF EXISTS "Owners and admins view restaurants" ON public.restaurants;

-- Owner reads own restaurant
CREATE POLICY "Owner read own restaurant"
ON public.restaurants FOR SELECT
TO authenticated
USING (auth.uid() = owner_id);

-- Super admin reads all
CREATE POLICY "Super admin read all restaurants"
ON public.restaurants FOR SELECT
TO authenticated
USING (is_super_admin());

-- Staff reads ONLY the restaurant they belong to (active link)
CREATE POLICY "Staff read own restaurant only"
ON public.restaurants FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.staff_members sm
    WHERE sm.restaurant_id = restaurants.id
      AND sm.user_id = auth.uid()
      AND sm.is_active = true
  )
);