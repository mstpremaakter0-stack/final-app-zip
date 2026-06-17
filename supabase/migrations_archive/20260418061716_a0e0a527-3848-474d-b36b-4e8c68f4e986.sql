CREATE TABLE public.waiter_calls (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.waiter_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone create waiter call"
ON public.waiter_calls FOR INSERT
WITH CHECK (true);

CREATE POLICY "Owner view waiter calls"
ON public.waiter_calls FOR SELECT
USING (public.owns_restaurant(restaurant_id));

CREATE POLICY "Owner update waiter calls"
ON public.waiter_calls FOR UPDATE
USING (public.owns_restaurant(restaurant_id));

CREATE POLICY "Owner delete waiter calls"
ON public.waiter_calls FOR DELETE
USING (public.owns_restaurant(restaurant_id));

ALTER TABLE public.waiter_calls REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.waiter_calls;

CREATE INDEX idx_waiter_calls_restaurant_status ON public.waiter_calls(restaurant_id, status);