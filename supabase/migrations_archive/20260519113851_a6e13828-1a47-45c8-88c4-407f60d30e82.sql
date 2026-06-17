CREATE OR REPLACE FUNCTION public.trigger_rider_dispatch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  proj_ref text := 'dnkwjbnfnegmltxldwjx';
  fn_url text;
  should_dispatch boolean := false;
BEGIN
  IF NEW.rider_id IS NULL
     AND COALESCE(NEW.fulfillment_type, 'delivery') IN ('delivery', 'preorder_delivery') THEN
    should_dispatch :=
      (TG_OP = 'INSERT'
        AND NEW.status IN ('pending'::public.online_order_status, 'confirmed'::public.online_order_status, 'preparing'::public.online_order_status, 'ready'::public.online_order_status))
      OR
      (TG_OP = 'UPDATE'
        AND NEW.status = 'ready'::public.online_order_status
        AND OLD.status IS DISTINCT FROM 'ready'::public.online_order_status);
  END IF;

  IF should_dispatch THEN
    fn_url := 'https://' || proj_ref || '.supabase.co/functions/v1/rider-smart-dispatch';
    PERFORM net.http_post(
      url := fn_url,
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('order_id', NEW.id)
    );
  END IF;

  RETURN NEW;
END;
$function$;