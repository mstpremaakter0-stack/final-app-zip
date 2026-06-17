
DROP POLICY IF EXISTS "auth_users_insert_own_proofs" ON public.payment_verifications;

CREATE POLICY "auth_users_insert_own_proofs" ON public.payment_verifications
  FOR INSERT TO authenticated
  WITH CHECK (
    (entry_user_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.entry_users eu WHERE eu.id = entry_user_id AND eu.user_id = auth.uid()))
    OR (rider_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid()))
    OR (owner_restaurant_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.restaurants rt WHERE rt.id = owner_restaurant_id AND rt.owner_id = auth.uid()))
  );
