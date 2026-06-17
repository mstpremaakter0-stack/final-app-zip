
-- Helper function (in case it doesn't exist)
CREATE OR REPLACE FUNCTION public.tg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Owner profile table
CREATE TABLE IF NOT EXISTS public.owner_profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_name TEXT,
  phone TEXT,
  city TEXT,
  area TEXT,
  full_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.owner_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners view own profile" ON public.owner_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Owners insert own profile" ON public.owner_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners update own profile" ON public.owner_profiles FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER trg_owner_profiles_updated
  BEFORE UPDATE ON public.owner_profiles
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Security questions table
CREATE TABLE IF NOT EXISTS public.owner_security_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  question TEXT NOT NULL,
  answer_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_owner_security_questions_email ON public.owner_security_questions(lower(email));

ALTER TABLE public.owner_security_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners view own security q" ON public.owner_security_questions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Owners insert own security q" ON public.owner_security_questions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners update own security q" ON public.owner_security_questions FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER trg_owner_security_q_updated
  BEFORE UPDATE ON public.owner_security_questions
  FOR EACH ROW EXECUTE FUNCTION public.tg_set_updated_at();

-- Public RPC: lookup security question by email
CREATE OR REPLACE FUNCTION public.get_security_question_by_email(_email TEXT)
RETURNS TEXT
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT question FROM public.owner_security_questions
  WHERE lower(email) = lower(_email) LIMIT 1;
$$;

-- Public RPC: verify answer using bcrypt
CREATE OR REPLACE FUNCTION public.verify_security_answer(_email TEXT, _answer TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.owner_security_questions
    WHERE lower(email) = lower(_email)
      AND answer_hash = extensions.crypt(lower(trim(_answer)), answer_hash)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_security_question_by_email(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_security_answer(TEXT, TEXT) TO anon, authenticated;
