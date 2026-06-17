
-- Replace safe_update_restaurant with a generic jsonb_populate_record-based version
-- so admins can patch any column without us re-listing each one.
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
  merged public.restaurants;
  updated_row public.restaurants;
BEGIN
  SELECT * INTO current_row FROM public.restaurants WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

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

  -- Merge: start from current row, overlay patch keys via jsonb_populate_record.
  merged := jsonb_populate_record(
    current_row,
    (to_jsonb(current_row) || p_patch)
  );

  -- Hard-protect identity / audit columns so a patch can never spoof them.
  merged.id := current_row.id;
  merged.owner_id := current_row.owner_id;
  merged.created_at := current_row.created_at;

  UPDATE public.restaurants
  SET   name = merged.name,
        tagline = merged.tagline,
        address = merged.address,
        phone = merged.phone,
        primary_color = merged.primary_color,
        logo_url = merged.logo_url,
        banner_url = merged.banner_url,
        bkash_number = merged.bkash_number,
        nagad_number = merged.nagad_number,
        alert_email = merged.alert_email,
        alert_whatsapp = merged.alert_whatsapp,
        open_time = merged.open_time,
        close_time = merged.close_time,
        platform_fee_percent = merged.platform_fee_percent,
        online_enabled = merged.online_enabled,
        is_busy_manual = merged.is_busy_manual
  WHERE id = p_id
  RETURNING * INTO updated_row;

  RETURN updated_row;
END;
$$;
