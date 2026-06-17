-- Subscription tier system
CREATE TYPE public.subscription_tier AS ENUM ('free', 'pro', 'platinum');

ALTER TABLE public.restaurants
  ADD COLUMN tier public.subscription_tier NOT NULL DEFAULT 'free',
  ADD COLUMN tier_expires_at TIMESTAMPTZ,
  ADD COLUMN tier_updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Helper: get effective tier (auto-downgrade if expired)
CREATE OR REPLACE FUNCTION public.get_restaurant_tier(_restaurant_id UUID)
RETURNS public.subscription_tier
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN tier = 'free' THEN 'free'::subscription_tier
    WHEN tier_expires_at IS NULL THEN tier
    WHEN tier_expires_at > now() THEN tier
    ELSE 'free'::subscription_tier
  END
  FROM public.restaurants
  WHERE id = _restaurant_id;
$$;

-- Feature check: returns true if tier unlocks the feature
CREATE OR REPLACE FUNCTION public.tier_has_feature(_restaurant_id UUID, _feature TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.subscription_tier;
BEGIN
  t := public.get_restaurant_tier(_restaurant_id);
  RETURN CASE _feature
    WHEN 'spin'           THEN t IN ('pro', 'platinum')
    WHEN 'upsell'         THEN t IN ('pro', 'platinum')
    WHEN 'reviews'        THEN t IN ('pro', 'platinum')
    WHEN 'unlimited_menu' THEN t IN ('pro', 'platinum')
    WHEN 'custom_domain'  THEN t = 'platinum'
    WHEN 'analytics'      THEN t = 'platinum'
    WHEN 'lower_fee'      THEN t = 'platinum'
    ELSE FALSE
  END;
END;
$$;

-- Super admin updates tier
CREATE OR REPLACE FUNCTION public.set_restaurant_tier(
  _restaurant_id UUID,
  _tier public.subscription_tier,
  _expires_at TIMESTAMPTZ DEFAULT NULL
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
      tier_updated_at = now()
  WHERE id = _restaurant_id;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'set_tier', 'restaurant', _restaurant_id::text,
          jsonb_build_object('tier', _tier, 'expires_at', _expires_at));

  RETURN jsonb_build_object('success', true);
END;
$$;