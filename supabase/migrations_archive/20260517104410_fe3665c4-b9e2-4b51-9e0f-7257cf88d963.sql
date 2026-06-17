ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS fulfillment_type text NOT NULL DEFAULT 'delivery',
  ADD COLUMN IF NOT EXISTS scheduled_for timestamptz,
  ADD COLUMN IF NOT EXISTS group_code text;

UPDATE public.online_orders SET fulfillment_type='delivery' WHERE fulfillment_type IS NULL;

CREATE INDEX IF NOT EXISTS online_orders_fulfillment_idx ON public.online_orders(restaurant_id, fulfillment_type);
CREATE INDEX IF NOT EXISTS online_orders_scheduled_idx ON public.online_orders(restaurant_id, scheduled_for);