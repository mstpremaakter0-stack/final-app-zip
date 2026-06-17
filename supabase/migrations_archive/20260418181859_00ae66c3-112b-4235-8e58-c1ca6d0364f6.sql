
-- Add sentiment + AI summary columns to customer_reviews for AI feedback analysis
ALTER TABLE public.customer_reviews
  ADD COLUMN IF NOT EXISTS sentiment text,
  ADD COLUMN IF NOT EXISTS ai_summary text,
  ADD COLUMN IF NOT EXISTS owner_notified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS owner_seen boolean NOT NULL DEFAULT false;

-- Add owner email/whatsapp for alerts (whatsapp optional, email pulled from auth)
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS alert_email text,
  ADD COLUMN IF NOT EXISTS alert_whatsapp text;

-- Index for fast unseen-low-rating lookups
CREATE INDEX IF NOT EXISTS idx_customer_reviews_low_unseen
  ON public.customer_reviews (restaurant_id, owner_seen)
  WHERE rating <= 2;

-- RPC to mark a review as seen by the owner (used for clearing the red banner)
CREATE OR REPLACE FUNCTION public.mark_review_seen(_review_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant uuid;
BEGIN
  SELECT restaurant_id INTO v_restaurant
  FROM public.customer_reviews
  WHERE id = _review_id;

  IF v_restaurant IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found');
  END IF;

  IF NOT public.owns_restaurant(v_restaurant) THEN
    RETURN jsonb_build_object('success', false, 'error', 'forbidden');
  END IF;

  UPDATE public.customer_reviews
  SET owner_seen = true
  WHERE id = _review_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- RPC to mark all low-rated reviews as seen
CREATE OR REPLACE FUNCTION public.mark_all_low_reviews_seen(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'forbidden');
  END IF;

  UPDATE public.customer_reviews
  SET owner_seen = true
  WHERE restaurant_id = _restaurant_id
    AND rating <= 2
    AND owner_seen = false;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Allow public to update sentiment/ai_summary/owner_notified ONLY (used by edge fn after insert)
-- Actually: edge function will use service role key, so no extra policy needed.
