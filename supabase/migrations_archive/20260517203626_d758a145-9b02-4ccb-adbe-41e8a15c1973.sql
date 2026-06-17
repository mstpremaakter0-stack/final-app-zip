CREATE OR REPLACE FUNCTION public.protect_entry_user_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() = OLD.user_id
     AND current_setting('app.entry_internal_update', true) IS DISTINCT FROM 'on'
     AND pg_trigger_depth() <= 1
     AND NOT (public.is_super_admin() OR public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    IF NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.nid_number IS DISTINCT FROM OLD.nid_number
       OR NEW.nid_document_url IS DISTINCT FROM OLD.nid_document_url
       OR NEW.business_name IS DISTINCT FROM OLD.business_name
       OR NEW.business_document_url IS DISTINCT FROM OLD.business_document_url
       OR NEW.verification_note IS DISTINCT FROM OLD.verification_note
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by THEN
      RAISE EXCEPTION 'Only name and phone can be edited directly';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_entry_verification(
  _nid_number text,
  _nid_document_url text,
  _business_name text,
  _business_document_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_entry_id uuid;
BEGIN
  SELECT id INTO v_entry_id
  FROM public.entry_users
  WHERE user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry profile not found';
  END IF;

  IF nullif(trim(_nid_number), '') IS NULL THEN
    RAISE EXCEPTION 'NID number is required';
  END IF;

  IF nullif(trim(_nid_document_url), '') IS NULL THEN
    RAISE EXCEPTION 'NID document is required';
  END IF;

  IF nullif(trim(_business_name), '') IS NULL THEN
    RAISE EXCEPTION 'Business name is required';
  END IF;

  IF nullif(trim(_business_document_url), '') IS NULL THEN
    RAISE EXCEPTION 'Business document is required';
  END IF;

  PERFORM set_config('app.entry_internal_update', 'on', true);

  UPDATE public.entry_users
  SET nid_number = trim(_nid_number),
      nid_document_url = trim(_nid_document_url),
      business_name = trim(_business_name),
      business_document_url = trim(_business_document_url),
      verification_status = 'pending'::public.entry_verification_status,
      verification_note = NULL,
      verified_at = NULL,
      verified_by = NULL,
      updated_at = now()
  WHERE id = v_entry_id;

  RETURN jsonb_build_object('success', true, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_entry_verification(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_entry_verification(text, text, text, text) TO authenticated;