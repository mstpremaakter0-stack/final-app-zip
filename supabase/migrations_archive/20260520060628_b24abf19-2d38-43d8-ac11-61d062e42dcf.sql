CREATE OR REPLACE FUNCTION public.staff_list_colleagues(_staff_id uuid, _pin text)
RETURNS TABLE(id uuid, name text, staff_role staff_role, is_active boolean)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _restaurant_id uuid;
BEGIN
  SELECT restaurant_id INTO _restaurant_id
  FROM public.staff_members
  WHERE staff_members.id = _staff_id
    AND pin_code = _pin
    AND is_active = true
  LIMIT 1;

  IF _restaurant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT sm.id, sm.name, sm.staff_role, sm.is_active
  FROM public.staff_members sm
  WHERE sm.restaurant_id = _restaurant_id
    AND sm.is_active = true
  ORDER BY sm.name;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.staff_list_colleagues(uuid, text) TO anon, authenticated;