CREATE OR REPLACE FUNCTION public.notify_on_new_offer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url constant text := 'https://dnkwjbnfnegmltxldwjx.supabase.co';
  v_anon constant text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRua3dqYm5mbmVnbWx0eGxkd2p4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzODMxMTIsImV4cCI6MjA5MTk1OTExMn0.84THsQ65RfbMHiM8VjXZMMX1q8sGdyODboCkvabBMpQ';
  v_restaurant_name text;
  v_payload jsonb;
BEGIN
  IF NEW.is_active IS DISTINCT FROM true THEN RETURN NEW; END IF;
  IF NEW.start_at IS NOT NULL AND NEW.start_at > now() THEN RETURN NEW; END IF;

  SELECT name INTO v_restaurant_name FROM public.restaurants WHERE id = NEW.restaurant_id;

  v_payload := jsonb_build_object(
    'restaurant_id', NEW.restaurant_id,
    'title', '🎉 নতুন অফার: ' || COALESCE(NEW.title, ''),
    'body', COALESCE(NEW.discount_percent::text || '% OFF · ', '') || COALESCE(NEW.description, COALESCE(v_restaurant_name,'')),
    'url', '/online',
    'icon', '/placeholder.svg'
  );

  PERFORM net.http_post(
    url := v_url || '/functions/v1/send-push-notification',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || v_anon,
      'apikey', v_anon
    ),
    body := v_payload
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_offer_push ON public.loyalty_offers;
CREATE TRIGGER trg_loyalty_offer_push
  AFTER INSERT ON public.loyalty_offers
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_offer();