-- 1. enum for source
DO $$ BEGIN
  CREATE TYPE public.entry_user_source AS ENUM ('master_link', 'flavor_owner');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. column
ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS source public.entry_user_source NOT NULL DEFAULT 'master_link';

-- 3. backfill: anyone who owns a restaurant => flavor_owner
UPDATE public.entry_users eu
SET source = 'flavor_owner'
WHERE EXISTS (
  SELECT 1 FROM public.restaurants r WHERE r.owner_id = eu.user_id
);

-- 4. update trigger function to honor entry_source metadata
CREATE OR REPLACE FUNCTION public.handle_new_entry_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_role public.entry_user_role;
  v_source public.entry_user_source;
BEGIN
  IF (NEW.raw_user_meta_data->>'is_entry_user') = 'true' THEN
    v_role := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'entry_role','')::public.entry_user_role,
      'customer'::public.entry_user_role
    );
    v_source := COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'entry_source','')::public.entry_user_source,
      'master_link'::public.entry_user_source
    );
    INSERT INTO public.entry_users (user_id, name, phone, role, source, verification_status)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
      NEW.raw_user_meta_data->>'phone',
      v_role,
      v_source,
      CASE
        WHEN v_source = 'flavor_owner'::public.entry_user_source THEN 'approved'::entry_verification_status
        WHEN v_role = 'customer'::public.entry_user_role THEN 'approved'::entry_verification_status
        ELSE 'unsubmitted'::entry_verification_status
      END
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;