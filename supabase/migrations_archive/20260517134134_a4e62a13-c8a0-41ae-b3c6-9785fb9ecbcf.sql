CREATE OR REPLACE FUNCTION public.ensure_pickup_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result TEXT := '';
  i INT;
BEGIN
  IF NEW.fulfillment_type IN ('pickup','preorder_pickup') AND (NEW.pickup_code IS NULL OR NEW.pickup_code = '') THEN
    FOR i IN 1..10 LOOP
      result := result || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    END LOOP;
    NEW.pickup_code := result;
  END IF;
  RETURN NEW;
END;
$$;