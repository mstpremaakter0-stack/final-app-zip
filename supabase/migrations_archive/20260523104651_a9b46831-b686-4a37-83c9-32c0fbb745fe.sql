
DROP POLICY IF EXISTS "auth_users_insert_own_proofs" ON public.payment_verifications;

CREATE POLICY "auth_users_insert_own_proofs" ON public.payment_verifications
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND (
      (entry_user_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.entry_users eu WHERE eu.id = entry_user_id AND eu.user_id = auth.uid()))
      OR (rider_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_id AND r.user_id = auth.uid()))
      OR (owner_restaurant_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.restaurants rt WHERE rt.id = owner_restaurant_id AND rt.owner_id = auth.uid()))
    )
  );

-- Storage bucket for payment proofs
INSERT INTO storage.buckets (id, name, public)
VALUES ('payment-proofs', 'payment-proofs', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "users_upload_own_payment_proofs" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-proofs' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "users_read_own_payment_proofs" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'payment-proofs' AND (
    auth.uid()::text = (storage.foldername(name))[1]
    OR has_role(auth.uid(),'admin')
    OR has_role(auth.uid(),'super_admin')
  ));

CREATE POLICY "users_delete_own_payment_proofs" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'payment-proofs' AND auth.uid()::text = (storage.foldername(name))[1]);
