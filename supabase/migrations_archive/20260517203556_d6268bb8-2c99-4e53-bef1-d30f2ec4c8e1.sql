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
  v_user_id uuid;
BEGIN
  SELECT id, user_id INTO v_entry_id, v_user_id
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

  UPDATE public.entry_users
  SET user_id = NULL,
      nid_number = trim(_nid_number),
      nid_document_url = trim(_nid_document_url),
      business_name = trim(_business_name),
      business_document_url = trim(_business_document_url),
      verification_status = 'pending'::public.entry_verification_status,
      verification_note = NULL,
      verified_at = NULL,
      verified_by = NULL,
      updated_at = now()
  WHERE id = v_entry_id;

  UPDATE public.entry_users
  SET user_id = v_user_id
  WHERE id = v_entry_id;

  RETURN jsonb_build_object('success', true, 'status', 'pending');
END;
$$;

REVOKE ALL ON FUNCTION public.submit_entry_verification(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_entry_verification(text, text, text, text) TO authenticated;