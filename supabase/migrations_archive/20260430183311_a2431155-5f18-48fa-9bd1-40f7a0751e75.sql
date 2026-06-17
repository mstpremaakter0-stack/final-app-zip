-- Missing indexes
CREATE INDEX IF NOT EXISTS idx_orders_table_history
  ON public.orders (restaurant_id, table_id, created_at DESC)
  WHERE table_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status
  ON public.orders (restaurant_id, status);

CREATE INDEX IF NOT EXISTS idx_waiter_calls_active
  ON public.waiter_calls (restaurant_id, status, created_at DESC)
  WHERE status = 'pending';

-- Duplicate cleanup
DROP INDEX IF EXISTS public.idx_order_items_order;
DROP INDEX IF EXISTS public.idx_reviews_restaurant_created;
DROP INDEX IF EXISTS public.idx_menu_items_restaurant;