CREATE INDEX IF NOT EXISTS idx_online_orders_restaurant_created ON public.online_orders (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_orders_status_created    ON public.online_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_online_orders_phone_created     ON public.online_orders (customer_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_online ON public.menu_items (restaurant_id, is_online_enabled);
CREATE INDEX IF NOT EXISTS idx_menu_items_category          ON public.menu_items (category);

CREATE INDEX IF NOT EXISTS idx_restaurants_slug ON public.restaurants (slug);

CREATE INDEX IF NOT EXISTS idx_restaurant_tables_restaurant ON public.restaurant_tables (restaurant_id);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status_created ON public.orders (restaurant_id, status, created_at DESC);