CREATE INDEX IF NOT EXISTS idx_oo_restaurant_created ON public.online_orders(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_oo_status_created ON public.online_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_oo_order_code ON public.online_orders(order_code);
CREATE INDEX IF NOT EXISTS idx_oo_customer_phone ON public.online_orders(customer_phone) WHERE customer_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_menu_items_rest_avail ON public.menu_items(restaurant_id, is_available);
CREATE INDEX IF NOT EXISTS idx_menu_items_rest_cat ON public.menu_items(restaurant_id, category);

CREATE INDEX IF NOT EXISTS idx_restaurants_slug ON public.restaurants(slug);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON public.orders(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(restaurant_id, status);

CREATE INDEX IF NOT EXISTS idx_loyalty_offers_rest_active ON public.loyalty_offers(restaurant_id, is_active) WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_reservations_rest_sched ON public.reservations(restaurant_id, scheduled_at DESC);

ANALYZE public.online_orders;
ANALYZE public.menu_items;
ANALYZE public.restaurants;
ANALYZE public.orders;