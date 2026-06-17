CREATE OR REPLACE FUNCTION public.redeem_reward_coupon(_code text, _restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row review_rewards%ROWTYPE;
BEGIN
  -- Only owner of the restaurant can redeem
  IF NOT public.owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authorized');
  END IF;

  SELECT * INTO _row
  FROM public.review_rewards
  WHERE code = upper(trim(_code))
    AND restaurant_id = _restaurant_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_found');
  END IF;

  IF _row.redeemed THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_redeemed', 'redeemed_at', _row.redeemed_at);
  END IF;

  IF _row.expires_at < now() THEN
    RETURN jsonb_build_object('success', false, 'error', 'expired', 'expires_at', _row.expires_at);
  END IF;

  UPDATE public.review_rewards
     SET redeemed = true, redeemed_at = now()
   WHERE id = _row.id;

  RETURN jsonb_build_object(
    'success', true,
    'code', _row.code,
    'discount_percent', _row.discount_percent,
    'redeemed_at', now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_reward_coupon(text, uuid) TO authenticated, anon;