CREATE TABLE IF NOT EXISTS public.customer_user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name text,
  phone text,
  email text,
  house text,
  road text,
  area text,
  thana text,
  district text,
  postcode text,
  landmark text,
  latitude numeric,
  longitude numeric,
  marketing_consent boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cup_select_own"
  ON public.customer_user_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "cup_insert_own"
  ON public.customer_user_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "cup_update_own"
  ON public.customer_user_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.touch_customer_user_profiles()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_customer_user_profiles ON public.customer_user_profiles;
CREATE TRIGGER trg_touch_customer_user_profiles
  BEFORE UPDATE ON public.customer_user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_customer_user_profiles();

CREATE OR REPLACE FUNCTION public.handle_new_customer_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.raw_user_meta_data->>'is_customer_user') = 'true' THEN
    INSERT INTO public.customer_user_profiles (user_id, name, phone, email)
    VALUES (
      NEW.id,
      NEW.raw_user_meta_data->>'name',
      NEW.raw_user_meta_data->>'phone',
      NEW.email
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_customer_user_created ON auth.users;
CREATE TRIGGER on_auth_customer_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_customer_user();