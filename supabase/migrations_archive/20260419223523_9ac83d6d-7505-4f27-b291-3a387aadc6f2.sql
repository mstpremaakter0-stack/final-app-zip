-- Performance indexes (idempotent, IF NOT EXISTS)
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON public.orders(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON public.orders(customer_phone) WHERE customer_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_device ON public.orders(device_id) WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant ON public.menu_items(restaurant_id) WHERE is_available = true;

CREATE INDEX IF NOT EXISTS idx_customer_profiles_restaurant_phone ON public.customer_profiles(restaurant_id, phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customer_profiles_restaurant_device ON public.customer_profiles(restaurant_id, device_id);

CREATE INDEX IF NOT EXISTS idx_reviews_restaurant_created ON public.customer_reviews(restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_loyalty_tx_phone_created ON public.loyalty_transactions(phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_restaurant_active ON public.inventory_items(restaurant_id) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_credit_tx_restaurant_created ON public.credit_transactions(restaurant_id, created_at DESC);