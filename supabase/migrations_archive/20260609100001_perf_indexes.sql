-- Performance: add missing indexes for 10k+ user scale

-- customer_wallets: phone is the primary lookup key (loyalty check per order)
-- Without this, every loyalty RPC does a full table scan.
CREATE INDEX IF NOT EXISTS idx_customer_wallets_phone
  ON public.customer_wallets (phone);

-- orders: pre_order_takeaway filter used in new Bookings page
-- Partial index — only covers takeaway rows, very small and fast.
CREATE INDEX IF NOT EXISTS idx_orders_takeaway_restaurant
  ON public.orders (restaurant_id, status, created_at DESC)
  WHERE order_type = 'pre_order_takeaway';
