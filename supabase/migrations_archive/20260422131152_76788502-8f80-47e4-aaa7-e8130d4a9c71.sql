-- Partial index for active orders per restaurant, newest first
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_active_created
  ON public.orders (restaurant_id, created_at DESC)
  WHERE status IN ('pending', 'confirmed', 'preparing', 'ready');

-- General index for restaurant + created_at (covers history/pagination queries)
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created
  ON public.orders (restaurant_id, created_at DESC);

-- Speed up order_items lookups by parent order
CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

-- Speed up order_item_addons lookups by parent item (kitchen addon fetch)
CREATE INDEX IF NOT EXISTS idx_order_item_addons_order_item_id
  ON public.order_item_addons (order_item_id);