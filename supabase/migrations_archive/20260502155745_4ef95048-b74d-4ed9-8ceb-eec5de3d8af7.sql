-- Step 6: Performance indexes for owner-facing hot queries

CREATE INDEX IF NOT EXISTS idx_customer_reviews_unseen
  ON public.customer_reviews (restaurant_id, created_at DESC)
  WHERE owner_seen = false;

CREATE INDEX IF NOT EXISTS idx_credit_tx_restaurant_created
  ON public.credit_transactions (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_shifts_open_lookup
  ON public.cash_shifts (restaurant_id, opened_at DESC)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_inventory_tx_restaurant_created
  ON public.inventory_transactions (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_surveys_restaurant_created
  ON public.customer_surveys (restaurant_id, created_at DESC);