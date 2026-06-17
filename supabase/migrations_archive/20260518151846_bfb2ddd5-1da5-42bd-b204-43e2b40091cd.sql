
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE OR REPLACE FUNCTION public.trigger_rider_dispatch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  proj_ref text := 'dnkwjbnfnegmltxldwjx';
  fn_url text;
BEGIN
  -- Only dispatch when newly ready and unassigned, and delivery type
  IF NEW.status = 'ready'
     AND (OLD.status IS DISTINCT FROM 'ready')
     AND NEW.rider_id IS NULL
     AND COALESCE(NEW.fulfillment_type, 'delivery') = 'delivery' THEN
    fn_url := 'https://' || proj_ref || '.supabase.co/functions/v1/rider-smart-dispatch';
    PERFORM net.http_post(
      url := fn_url,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dispatch_rider ON public.online_orders;
CREATE TRIGGER trg_dispatch_rider
  AFTER UPDATE OF status ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.trigger_rider_dispatch();
