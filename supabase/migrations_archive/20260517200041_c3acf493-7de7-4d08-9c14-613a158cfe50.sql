ALTER TABLE public.donations
ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.record_referral_signup(_code text, _referee_phone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_code text := upper(trim(coalesce(_code, '')));
  clean_phone text := regexp_replace(coalesce(_referee_phone, ''), '[^0-9+]', '', 'g');
  ref_phone text;
BEGIN
  IF clean_code = '' OR clean_phone = '' THEN
    RETURN;
  END IF;

  SELECT phone INTO ref_phone
  FROM public.referral_codes
  WHERE upper(code) = clean_code
  LIMIT 1;

  IF ref_phone IS NULL OR ref_phone = clean_phone THEN
    RETURN;
  END IF;

  INSERT INTO public.referrals (referrer_phone, referee_phone, code, status)
  VALUES (ref_phone, clean_phone, clean_code, 'pending')
  ON CONFLICT (referee_phone) DO NOTHING;

  UPDATE public.referral_codes
  SET uses_count = uses_count + 1
  WHERE upper(code) = clean_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_referral_converted(_referee_phone text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_phone text := regexp_replace(coalesce(_referee_phone, ''), '[^0-9+]', '', 'g');
BEGIN
  IF clean_phone = '' THEN
    RETURN;
  END IF;

  UPDATE public.referrals
  SET status = 'converted', reward_issued_at = coalesce(reward_issued_at, now())
  WHERE referee_phone = clean_phone
    AND status = 'pending';
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_referral_signup(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_referral_converted(text) TO anon, authenticated;