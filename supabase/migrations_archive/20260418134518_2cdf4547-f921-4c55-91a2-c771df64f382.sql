-- Fix target_id type mismatch + add enabled toggle
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS tier_features_enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE OR REPLACE FUNCTION public.get_restaurant_tier(_restaurant_id UUID)
RETURNS public.subscription_tier
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT tier_features_enabled THEN 'free'::subscription_tier
    WHEN tier = 'free' THEN 'free'::subscription_tier
    WHEN tier_expires_at IS NULL THEN tier
    WHEN tier_expires_at > now() THEN tier
    ELSE 'free'::subscription_tier
  END
  FROM public.restaurants
  WHERE id = _restaurant_id;
$$;

CREATE OR REPLACE FUNCTION public.set_restaurant_tier(
  _restaurant_id UUID,
  _tier public.subscription_tier,
  _expires_at TIMESTAMPTZ DEFAULT NULL,
  _enabled BOOLEAN DEFAULT TRUE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admin');
  END IF;

  UPDATE public.restaurants
  SET tier = _tier,
      tier_expires_at = _expires_at,
      tier_features_enabled = COALESCE(_enabled, TRUE),
      tier_updated_at = now()
  WHERE id = _restaurant_id;

  -- target_id is UUID, pass UUID directly
  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'set_tier', 'restaurant', _restaurant_id,
          jsonb_build_object('tier', _tier, 'expires_at', _expires_at, 'enabled', _enabled));

  RETURN jsonb_build_object('success', true);
END;
$$;