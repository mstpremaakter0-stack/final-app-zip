CREATE POLICY "Restaurant owner can self-register entry profile"
ON public.entry_users
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM public.restaurants WHERE owner_id = auth.uid())
);