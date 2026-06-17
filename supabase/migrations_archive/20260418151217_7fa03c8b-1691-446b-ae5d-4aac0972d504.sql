-- Helper function: check if a user is staff (any restaurant)
CREATE OR REPLACE FUNCTION public.is_staff_user(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.staff_members
    WHERE user_id = _user_id AND is_active = true
  );
$$;

-- Helper: get staff record for current authenticated user
CREATE OR REPLACE FUNCTION public.get_my_staff_record()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT jsonb_build_object(
    'success', true,
    'staff_id', sm.id,
    'name', sm.name,
    'staff_role', sm.staff_role,
    'pin_code', sm.pin_code,
    'restaurant_id', sm.restaurant_id,
    'restaurant_name', r.name,
    'restaurant_slug', r.slug,
    'primary_color', r.primary_color,
    'is_active', sm.is_active
  )
  INTO _result
  FROM public.staff_members sm
  JOIN public.restaurants r ON r.id = sm.restaurant_id
  WHERE sm.user_id = auth.uid() AND sm.is_active = true
  LIMIT 1;

  IF _result IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_staff_record');
  END IF;

  RETURN _result;
END;
$$;

-- Helper: list colleagues (read-only, same restaurant) for authenticated staff
CREATE OR REPLACE FUNCTION public.staff_list_colleagues()
RETURNS TABLE(id uuid, name text, staff_role staff_role, is_active boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _restaurant_id uuid;
BEGIN
  SELECT restaurant_id INTO _restaurant_id
  FROM public.staff_members
  WHERE user_id = auth.uid() AND is_active = true
  LIMIT 1;

  IF _restaurant_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT sm.id, sm.name, sm.staff_role, sm.is_active
  FROM public.staff_members sm
  WHERE sm.restaurant_id = _restaurant_id AND sm.is_active = true
  ORDER BY sm.name;
END;
$$;

-- Helper: verify PIN for currently authenticated staff (gate check)
CREATE OR REPLACE FUNCTION public.staff_verify_my_pin(_pin text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _stored text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT pin_code INTO _stored
  FROM public.staff_members
  WHERE user_id = auth.uid() AND is_active = true
  LIMIT 1;

  IF _stored IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_pin');
  END IF;

  IF _stored = _pin THEN
    RETURN jsonb_build_object('success', true);
  END IF;

  RETURN jsonb_build_object('success', false, 'error', 'invalid_pin');
END;
$$;