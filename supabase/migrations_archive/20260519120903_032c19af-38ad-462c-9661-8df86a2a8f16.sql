CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_slug TEXT;
  v_restaurant_id UUID;
  v_suffix INT := 0;
  v_base_slug TEXT;
BEGIN
  v_name := COALESCE(NEW.raw_user_meta_data->>'restaurant_name', NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1));

  INSERT INTO public.profiles (id, full_name) VALUES (NEW.id, v_name)
  ON CONFLICT (id) DO NOTHING;

  -- Entry/master-link signups: do NOT create a Flavor restaurant/owner row
  IF COALESCE(NEW.raw_user_meta_data->>'is_entry_user', '') = 'true' THEN
    RETURN NEW;
  END IF;

  v_base_slug := lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_base_slug := trim(both '-' from v_base_slug);
  IF v_base_slug = '' THEN v_base_slug := 'restaurant'; END IF;
  v_slug := v_base_slug;
  WHILE EXISTS (SELECT 1 FROM public.restaurants WHERE slug = v_slug) LOOP
    v_suffix := v_suffix + 1;
    v_slug := v_base_slug || '-' || v_suffix;
  END LOOP;

  INSERT INTO public.restaurants (owner_id, name, slug)
  VALUES (NEW.id, v_name, v_slug)
  RETURNING id INTO v_restaurant_id;

  INSERT INTO public.user_roles (user_id, role, restaurant_id) VALUES (NEW.id, 'owner', v_restaurant_id);

  INSERT INTO public.restaurant_tables (restaurant_id, table_number)
  SELECT v_restaurant_id, n FROM generate_series(1, 5) n;

  RETURN NEW;
END;
$$;

-- Cleanup: remove restaurants wrongly auto-created for entry-user signups
DELETE FROM public.restaurants r
USING auth.users u
WHERE r.owner_id = u.id
  AND COALESCE(u.raw_user_meta_data->>'is_entry_user', '') = 'true';