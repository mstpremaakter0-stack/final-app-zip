CREATE TABLE public.review_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  review_id uuid REFERENCES public.customer_reviews(id) ON DELETE SET NULL,
  device_id text NOT NULL,
  code text NOT NULL UNIQUE,
  discount_percent numeric NOT NULL DEFAULT 10,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  redeemed boolean NOT NULL DEFAULT false,
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_review_rewards_device ON public.review_rewards(device_id, restaurant_id);
CREATE INDEX idx_review_rewards_code ON public.review_rewards(code);

ALTER TABLE public.review_rewards ENABLE ROW LEVEL SECURITY;

-- Anyone can insert a reward IF it ties to an existing review
CREATE POLICY "Insert reward with valid review" ON public.review_rewards
  FOR INSERT WITH CHECK (
    length(device_id) >= 8
    AND restaurant_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.customer_reviews cr
      WHERE cr.id = review_rewards.review_id
        AND cr.restaurant_id = review_rewards.restaurant_id
        AND cr.device_id = review_rewards.device_id
    )
  );

-- Public read so customer can fetch their own coupon by device_id (filtered client-side)
CREATE POLICY "Public read rewards" ON public.review_rewards
  FOR SELECT USING (true);

-- Owner can manage rewards for their restaurant (mark redeemed)
CREATE POLICY "Owner manage rewards" ON public.review_rewards
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));