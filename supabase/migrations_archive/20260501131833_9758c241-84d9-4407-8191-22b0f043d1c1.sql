-- 1. Drop true duplicate
DROP INDEX IF EXISTS public.idx_orders_restaurant_created;

-- 2. Bloated indexes — drop and recreate fresh
DROP INDEX IF EXISTS public.idx_order_items_order_id;
CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id);

DROP INDEX IF EXISTS public.idx_orders_staff;
CREATE INDEX idx_orders_staff ON public.orders USING btree (assigned_staff_id) WHERE assigned_staff_id IS NOT NULL;

DROP INDEX IF EXISTS public.idx_orders_restaurant_created_at;
CREATE INDEX idx_orders_restaurant_created_at ON public.orders USING btree (restaurant_id, created_at DESC);

DROP INDEX IF EXISTS public.idx_order_items_dispatched_at;
CREATE INDEX idx_order_items_dispatched_at ON public.order_items USING btree (dispatched_at);

DROP INDEX IF EXISTS public.idx_orders_restaurant_status_assigned;
CREATE INDEX idx_orders_restaurant_status_assigned ON public.orders USING btree (restaurant_id, status, assigned_staff_id);

DROP INDEX IF EXISTS public.idx_orders_restaurant_payment_status;
CREATE INDEX idx_orders_restaurant_payment_status ON public.orders USING btree (restaurant_id, payment_status);

DROP INDEX IF EXISTS public.idx_orders_restaurant;
CREATE INDEX idx_orders_restaurant ON public.orders USING btree (restaurant_id);

DROP INDEX IF EXISTS public.idx_orders_status;
CREATE INDEX idx_orders_status ON public.orders USING btree (status);

-- 3. Primary keys can't be dropped, but we can REINDEX them inside a transaction
REINDEX INDEX public.orders_pkey;
REINDEX INDEX public.order_items_pkey;