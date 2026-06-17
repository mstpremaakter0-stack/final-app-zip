CREATE OR REPLACE FUNCTION public.list_tippable_staff(_restaurant_id uuid)
RETURNS TABLE(id uuid, name text, staff_role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, name, staff_role::text
  FROM public.staff_members
  WHERE restaurant_id = _restaurant_id
    AND is_active = true
    AND staff_role::text IN ('waiter','manager','cashier')
  ORDER BY name;
$$;

GRANT EXECUTE ON FUNCTION public.list_tippable_staff(uuid) TO anon, authenticated;