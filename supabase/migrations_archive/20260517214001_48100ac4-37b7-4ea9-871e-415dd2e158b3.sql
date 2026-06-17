
ALTER TABLE public.customer_accounts
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS security_question text,
  ADD COLUMN IF NOT EXISTS security_answer_hash text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('customer-avatars', 'customer-avatars', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Customer avatars public read" ON storage.objects;
CREATE POLICY "Customer avatars public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'customer-avatars');

DROP POLICY IF EXISTS "Customer can upload own avatar" ON storage.objects;
CREATE POLICY "Customer can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'customer-avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Customer can update own avatar" ON storage.objects;
CREATE POLICY "Customer can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'customer-avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Customer can delete own avatar" ON storage.objects;
CREATE POLICY "Customer can delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'customer-avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
