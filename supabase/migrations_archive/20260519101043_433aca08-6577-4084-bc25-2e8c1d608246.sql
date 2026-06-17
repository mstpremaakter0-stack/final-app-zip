DO $$ BEGIN
  CREATE TYPE public.entry_user_role AS ENUM ('customer','shop','agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS role public.entry_user_role NOT NULL DEFAULT 'customer';

DO $$ BEGIN
  ALTER TABLE public.entry_users
    ADD CONSTRAINT entry_users_wallet_non_negative CHECK (wallet_balance >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DROP POLICY IF EXISTS "Restaurant owner can self-register entry profile" ON public.entry_users;
DROP POLICY IF EXISTS "Authenticated user can self-register entry profile" ON public.entry_users;
CREATE POLICY "Authenticated user can self-register entry profile"
  ON public.entry_users FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.protect_entry_user_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() = OLD.user_id
     AND current_setting('app.entry_internal_update', true) IS DISTINCT FROM 'on'
     AND pg_trigger_depth() <= 1
     AND NOT (public.is_super_admin() OR public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    IF NEW.wallet_balance IS DISTINCT FROM OLD.wallet_balance
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.role IS DISTINCT FROM OLD.role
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
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_entry_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role public.entry_user_role;
BEGIN
  IF (NEW.raw_user_meta_data->>'is_entry_user') = 'true' THEN
    v_role := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'entry_role','')::public.entry_user_role,
      'customer'::public.entry_user_role
    );
    INSERT INTO public.entry_users (user_id, name, phone, role, verification_status)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
      NEW.raw_user_meta_data->>'phone',
      v_role,
      CASE WHEN v_role = 'customer'::public.entry_user_role
           THEN 'approved'::entry_verification_status
           ELSE 'unsubmitted'::entry_verification_status
      END
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS "Entry user creates recharge request" ON public.entry_wallet_transactions;
CREATE POLICY "Entry user creates recharge request"
  ON public.entry_wallet_transactions FOR INSERT
  TO authenticated
  WITH CHECK (
    entry_user_id IN (
      SELECT id FROM public.entry_users
      WHERE user_id = auth.uid()
        AND is_active IS TRUE
        AND verification_status = 'approved'::entry_verification_status
    )
    AND type = 'recharge'::entry_txn_type
    AND status = 'pending'::entry_txn_status
  );