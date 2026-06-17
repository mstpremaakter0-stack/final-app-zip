
CREATE OR REPLACE FUNCTION public.save_owner_security_question(
  _email TEXT,
  _question TEXT,
  _answer TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  _uid UUID;
BEGIN
  _uid := auth.uid();
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.owner_security_questions(user_id, email, question, answer_hash)
  VALUES (_uid, _email, _question, extensions.crypt(lower(trim(_answer)), extensions.gen_salt('bf')))
  ON CONFLICT (user_id) DO UPDATE
    SET email = EXCLUDED.email,
        question = EXCLUDED.question,
        answer_hash = EXCLUDED.answer_hash,
        updated_at = now();

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_owner_security_question(TEXT, TEXT, TEXT) TO authenticated;
