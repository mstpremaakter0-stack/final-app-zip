DO $$
BEGIN
  CREATE TYPE public.entry_verification_status AS ENUM ('unsubmitted', 'pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS verification_status public.entry_verification_status NOT NULL DEFAULT 'unsubmitted',
  ADD COLUMN IF NOT EXISTS nid_number text,
  ADD COLUMN IF NOT EXISTS nid_document_url text,
  ADD COLUMN IF NOT EXISTS business_name text,
  ADD COLUMN IF NOT EXISTS business_document_url text,
  ADD COLUMN IF NOT EXISTS verification_note text,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by uuid;

CREATE INDEX IF NOT EXISTS idx_entry_users_verification_status
  ON public.entry_users (verification_status, created_at DESC);

INSERT INTO storage.buckets (id, name, public)
VALUES ('entry-verification-docs', 'entry-verification-docs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Entry users upload own verification docs" ON storage.objects;
CREATE POLICY "Entry users upload own verification docs"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'entry-verification-docs'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Entry users read own verification docs" ON storage.objects;
CREATE POLICY "Entry users read own verification docs"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'entry-verification-docs'
  AND (
    auth.uid()::text = (storage.foldername(name))[1]
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
  )
);

DROP POLICY IF EXISTS "Entry users update own verification docs" ON storage.objects;
CREATE POLICY "Entry users update own verification docs"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'entry-verification-docs'
  AND auth.uid()::text = (storage.foldername(name))[1]
)
WITH CHECK (
  bucket_id = 'entry-verification-docs'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Entry verification admin manages docs" ON storage.objects;
CREATE POLICY "Entry verification admin manages docs"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'entry-verification-docs'
  AND (
    public.has_role(auth.uid(), 'super_admin'::public.app_role)
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
  )
);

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

CREATE OR REPLACE FUNCTION public.review_entry_verification(
  _entry_user_id uuid,
  _approve boolean,
  _note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status public.entry_verification_status;
BEGIN
  IF NOT (public.is_super_admin() OR public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT verification_status INTO v_status
  FROM public.entry_users
  WHERE id = _entry_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entry user not found';
  END IF;

  UPDATE public.entry_users
  SET verification_status = CASE WHEN _approve THEN 'approved'::public.entry_verification_status ELSE 'rejected'::public.entry_verification_status END,
      verification_note = nullif(trim(coalesce(_note, '')), ''),
      verified_at = now(),
      verified_by = auth.uid(),
      updated_at = now()
  WHERE id = _entry_user_id;

  RETURN jsonb_build_object('success', true, 'approved', _approve);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_entry_verification(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_entry_verification(text, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.review_entry_verification(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_entry_verification(uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.deduct_entry_wallet_on_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance numeric;
  v_status public.entry_verification_status;
  v_active boolean;
BEGIN
  IF NEW.source = 'entry' AND NEW.entry_user_id IS NOT NULL THEN
    SELECT wallet_balance, verification_status, is_active
      INTO v_balance, v_status, v_active
    FROM public.entry_users
    WHERE id = NEW.entry_user_id
    FOR UPDATE;

    IF COALESCE(v_active, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Entry account is disabled';
    END IF;

    IF v_status IS DISTINCT FROM 'approved'::public.entry_verification_status THEN
      RAISE EXCEPTION 'Entry account is not verified yet';
    END IF;

    IF NEW.delivery_charge > 0 THEN
      IF v_balance IS NULL OR v_balance < NEW.delivery_charge THEN
        RAISE EXCEPTION 'Insufficient wallet balance';
      END IF;

      UPDATE public.entry_users
      SET wallet_balance = wallet_balance - NEW.delivery_charge,
          updated_at = now()
      WHERE id = NEW.entry_user_id;

      INSERT INTO public.entry_wallet_transactions (entry_user_id, amount, type, status, note, related_order_id)
      VALUES (NEW.entry_user_id, NEW.delivery_charge, 'deduction', 'approved', 'Order ' || NEW.order_code, NEW.id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;