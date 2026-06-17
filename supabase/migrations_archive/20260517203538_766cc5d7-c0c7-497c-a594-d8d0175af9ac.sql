DROP POLICY IF EXISTS "Entry user updates own basic info" ON public.entry_users;
CREATE POLICY "Entry user updates own basic info"
ON public.entry_users
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.protect_entry_user_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() = OLD.user_id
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

DROP TRIGGER IF EXISTS trg_protect_entry_user_self_update ON public.entry_users;
CREATE TRIGGER trg_protect_entry_user_self_update
BEFORE UPDATE ON public.entry_users
FOR EACH ROW
EXECUTE FUNCTION public.protect_entry_user_self_update();