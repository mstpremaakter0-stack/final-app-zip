ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS google_place_id text,
  ADD COLUMN IF NOT EXISTS google_review_threshold integer NOT NULL DEFAULT 5;

ALTER TABLE public.restaurants
  DROP CONSTRAINT IF EXISTS restaurants_google_review_threshold_check;
ALTER TABLE public.restaurants
  ADD CONSTRAINT restaurants_google_review_threshold_check
  CHECK (google_review_threshold BETWEEN 1 AND 5);