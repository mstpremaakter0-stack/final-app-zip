
ALTER TABLE public.online_order_reviews
  ADD COLUMN IF NOT EXISTS photo_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS food_names text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Enforce max 5 photos
DO $$ BEGIN
  ALTER TABLE public.online_order_reviews
    ADD CONSTRAINT online_order_reviews_max_5_photos
    CHECK (array_length(photo_urls, 1) IS NULL OR array_length(photo_urls, 1) <= 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Trigger to maintain updated_at
CREATE OR REPLACE FUNCTION public.touch_online_order_reviews_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_online_order_reviews_updated_at ON public.online_order_reviews;
CREATE TRIGGER trg_online_order_reviews_updated_at
BEFORE UPDATE ON public.online_order_reviews
FOR EACH ROW EXECUTE FUNCTION public.touch_online_order_reviews_updated_at();

-- Storage bucket for review photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('review-photos', 'review-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Review photos public read" ON storage.objects;
CREATE POLICY "Review photos public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'review-photos');

DROP POLICY IF EXISTS "Customer can upload own review photo" ON storage.objects;
CREATE POLICY "Customer can upload own review photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'review-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Customer can update own review photo" ON storage.objects;
CREATE POLICY "Customer can update own review photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'review-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Customer can delete own review photo" ON storage.objects;
CREATE POLICY "Customer can delete own review photo"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'review-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);
