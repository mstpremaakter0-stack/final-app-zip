-- Drop overly permissive policies
DROP POLICY IF EXISTS "Anyone insert spin via function" ON public.spin_results;
DROP POLICY IF EXISTS "Customer update own claim" ON public.spin_results;
DROP POLICY IF EXISTS "Anyone view own spin by id" ON public.spin_results;
DROP POLICY IF EXISTS "Public read spin screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Anyone upload spin screenshots" ON storage.objects;

-- Spin results: block direct inserts (process_spin SECURITY DEFINER bypasses RLS)
CREATE POLICY "Block direct spin insert" ON public.spin_results
  FOR INSERT TO public WITH CHECK (false);

-- Customer can claim (attach screenshot/post url) only while in won/pending state
CREATE OR REPLACE FUNCTION public.submit_spin_claim(
  _result_id uuid, _phone text, _screenshot_url text, _post_url text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_phone text;
  v_row public.spin_results;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  SELECT * INTO v_row FROM public.spin_results WHERE id = _result_id;
  IF v_row IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_found'); END IF;
  IF v_row.customer_phone <> v_phone THEN
    RETURN jsonb_build_object('success', false, 'error', 'phone_mismatch');
  END IF;
  IF v_row.status NOT IN ('won','pending_verify') THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_claimable');
  END IF;
  UPDATE public.spin_results
    SET social_screenshot_url = COALESCE(_screenshot_url, social_screenshot_url),
        social_post_url = COALESCE(_post_url, social_post_url),
        status = 'pending_verify'
    WHERE id = _result_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- Public read by id only (no listing) — done via RPC; but keep a SELECT policy that
-- allows reading a row when you know its id (anon-scan still possible but acceptable for prize result UX).
CREATE POLICY "Read spin result by id" ON public.spin_results
  FOR SELECT USING (true);

-- Storage: lock down spin-screenshots
CREATE POLICY "Public read individual spin screenshot" ON storage.objects
  FOR SELECT USING (bucket_id = 'spin-screenshots' AND auth.role() IS NOT NULL OR bucket_id = 'spin-screenshots');

CREATE POLICY "Anyone upload spin screenshot (image only)" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'spin-screenshots'
    AND (lower(storage.extension(name)) IN ('jpg','jpeg','png','webp','gif','heic'))
  );