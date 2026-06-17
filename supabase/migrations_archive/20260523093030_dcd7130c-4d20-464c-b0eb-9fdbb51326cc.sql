
-- Phase E1: Optimistic concurrency support for admin-critical tables.

-- 1. Add updated_at columns (idempotent).
ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Reuse / create a generic touch-trigger function.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Drop+recreate triggers so they idempotently bind.
DROP TRIGGER IF EXISTS trg_restaurants_updated_at ON public.restaurants;
CREATE TRIGGER trg_restaurants_updated_at
BEFORE UPDATE ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_menu_items_updated_at ON public.menu_items;
CREATE TRIGGER trg_menu_items_updated_at
BEFORE UPDATE ON public.menu_items
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Safe update for restaurants.
-- Returns the updated row. Raises 'conflict' (SQLSTATE P0001) with the
-- current server row in DETAIL when expected_updated_at doesn't match.
CREATE OR REPLACE FUNCTION public.safe_update_restaurant(
  p_id uuid,
  p_expected_updated_at timestamptz,
  p_patch jsonb
)
RETURNS public.restaurants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.restaurants;
  caller uuid := auth.uid();
  updated_row public.restaurants;
BEGIN
  SELECT * INTO current_row FROM public.restaurants WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Authorization: only owner OR admin.
  IF current_row.owner_id <> caller
     AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller AND role = 'admin')
  THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'conflict'
      USING ERRCODE = 'P0001',
            DETAIL = row_to_json(current_row)::text;
  END IF;

  -- Apply the patch using jsonb_populate_record so callers pass only changed fields.
  UPDATE public.restaurants r
  SET (name, name, tagline, address, phone, primary_color, logo_url, banner_url,
       bkash_number, nagad_number, alert_email, alert_whatsapp,
       open_time, close_time)
    = ROW(
        COALESCE(p_patch->>'name', r.name),
        COALESCE(p_patch->>'name', r.name),
        COALESCE(p_patch->>'tagline', r.tagline),
        COALESCE(p_patch->>'address', r.address),
        COALESCE(p_patch->>'phone', r.phone),
        COALESCE(p_patch->>'primary_color', r.primary_color),
        COALESCE(p_patch->>'logo_url', r.logo_url),
        COALESCE(p_patch->>'banner_url', r.banner_url),
        COALESCE(p_patch->>'bkash_number', r.bkash_number),
        COALESCE(p_patch->>'nagad_number', r.nagad_number),
        COALESCE(p_patch->>'alert_email', r.alert_email),
        COALESCE(p_patch->>'alert_whatsapp', r.alert_whatsapp),
        COALESCE((p_patch->>'open_time')::time, r.open_time),
        COALESCE((p_patch->>'close_time')::time, r.close_time)
      )
  WHERE r.id = p_id
  RETURNING * INTO updated_row;

  RETURN updated_row;
END;
$$;

-- 4. Safe update for menu_items.
CREATE OR REPLACE FUNCTION public.safe_update_menu_item(
  p_id uuid,
  p_expected_updated_at timestamptz,
  p_patch jsonb
)
RETURNS public.menu_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.menu_items;
  caller uuid := auth.uid();
  owner_of_restaurant uuid;
  updated_row public.menu_items;
BEGIN
  SELECT * INTO current_row FROM public.menu_items WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT owner_id INTO owner_of_restaurant FROM public.restaurants WHERE id = current_row.restaurant_id;
  IF owner_of_restaurant <> caller
     AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller AND role = 'admin')
  THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF current_row.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'conflict'
      USING ERRCODE = 'P0001',
            DETAIL = row_to_json(current_row)::text;
  END IF;

  UPDATE public.menu_items m
  SET name        = COALESCE(p_patch->>'name', m.name),
      name_bn     = COALESCE(p_patch->>'name_bn', m.name_bn),
      price       = COALESCE((p_patch->>'price')::numeric, m.price),
      image       = COALESCE(p_patch->>'image', m.image),
      category    = COALESCE(p_patch->>'category', m.category),
      description = COALESCE(p_patch->>'description', m.description),
      is_hot_deal = COALESCE((p_patch->>'is_hot_deal')::boolean, m.is_hot_deal),
      is_available= COALESCE((p_patch->>'is_available')::boolean, m.is_available)
  WHERE m.id = p_id
  RETURNING * INTO updated_row;

  RETURN updated_row;
END;
$$;
