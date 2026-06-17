-- 1. Feature matrix table (global per-mode/tier defaults)
CREATE TABLE public.tier_feature_matrix (
  feature_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT,
  free_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  pro_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  platinum_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  credit_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.tier_feature_matrix ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read matrix" ON public.tier_feature_matrix FOR SELECT USING (TRUE);
CREATE POLICY "Super admin update matrix" ON public.tier_feature_matrix FOR UPDATE USING (is_super_admin());
CREATE POLICY "Super admin insert matrix" ON public.tier_feature_matrix FOR INSERT WITH CHECK (is_super_admin());
CREATE POLICY "Super admin delete matrix" ON public.tier_feature_matrix FOR DELETE USING (is_super_admin());

-- 2. Per-restaurant override table
CREATE TABLE public.restaurant_feature_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL REFERENCES public.tier_feature_matrix(feature_key) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, feature_key)
);

ALTER TABLE public.restaurant_feature_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read overrides" ON public.restaurant_feature_overrides FOR SELECT USING (TRUE);
CREATE POLICY "Super admin manage overrides" ON public.restaurant_feature_overrides FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());

-- 3. Seed features
INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order) VALUES
  ('spin',             'Spin Wheel',         'Customer spin & win prizes',           FALSE, TRUE,  TRUE, TRUE, 1),
  ('upsell',           'Smart Upsell',       'Upsell rules & checkout suggestions',  FALSE, TRUE,  TRUE, TRUE, 2),
  ('reviews',          'Customer Reviews',   'Star ratings & review comments',       FALSE, TRUE,  TRUE, TRUE, 3),
  ('unlimited_menu',   'Unlimited Menu',     'Beyond 10 menu items',                 FALSE, TRUE,  TRUE, TRUE, 4),
  ('custom_domain',    'Custom Domain',      'Use own domain for menu',              FALSE, FALSE, TRUE, TRUE, 5),
  ('analytics',        'Advanced Analytics', 'Dashboard insights',                   FALSE, FALSE, TRUE, TRUE, 6),
  ('lower_fee',        'Lower Platform Fee', 'Discounted fee tier',                  FALSE, FALSE, TRUE, TRUE, 7),
  ('ai_suggestions',   'AI Suggestions',     'AI-powered upsell/recommendations',    FALSE, FALSE, TRUE, TRUE, 8),
  ('waiter_calls',     'Waiter Calls',       'Customer call-waiter button',          TRUE,  TRUE,  TRUE, TRUE, 9),
  ('customer_history', 'Customer History',   'Returning customer profiles',          FALSE, TRUE,  TRUE, TRUE, 10),
  ('gift_cards',       'Gift Cards',         'Issue gift cards to customers',        FALSE, FALSE, TRUE, TRUE, 11),
  ('winners_ticker',   'Winners Ticker',     'Public winners feed display',          FALSE, TRUE,  TRUE, TRUE, 12);

-- 4. Update tier_has_feature: check override → matrix → false
CREATE OR REPLACE FUNCTION public.tier_has_feature(_restaurant_id uuid, _feature text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_override boolean;
  v_mode text;
  v_tier subscription_tier;
  v_enabled boolean;
BEGIN
  -- 1. Per-restaurant override wins
  SELECT enabled INTO v_override
    FROM public.restaurant_feature_overrides
    WHERE restaurant_id = _restaurant_id AND feature_key = _feature;
  IF FOUND THEN RETURN v_override; END IF;

  -- 2. Global matrix by mode/tier
  SELECT billing_mode INTO v_mode FROM public.restaurants WHERE id = _restaurant_id;

  IF v_mode = 'credit' THEN
    SELECT credit_enabled INTO v_enabled FROM public.tier_feature_matrix WHERE feature_key = _feature;
    RETURN COALESCE(v_enabled, FALSE);
  END IF;

  v_tier := public.get_restaurant_tier(_restaurant_id);
  SELECT
    CASE v_tier
      WHEN 'free'     THEN free_enabled
      WHEN 'pro'      THEN pro_enabled
      WHEN 'platinum' THEN platinum_enabled
    END
  INTO v_enabled
  FROM public.tier_feature_matrix WHERE feature_key = _feature;

  RETURN COALESCE(v_enabled, FALSE);
END;
$$;

-- 5. RPC: admin sets per-restaurant override
CREATE OR REPLACE FUNCTION public.set_feature_override(_restaurant_id uuid, _feature text, _enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admin');
  END IF;

  INSERT INTO public.restaurant_feature_overrides (restaurant_id, feature_key, enabled)
  VALUES (_restaurant_id, _feature, _enabled)
  ON CONFLICT (restaurant_id, feature_key) DO UPDATE
    SET enabled = EXCLUDED.enabled, updated_at = now();

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'set_feature_override', 'restaurant', _restaurant_id,
          jsonb_build_object('feature', _feature, 'enabled', _enabled));

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 6. RPC: clear override (revert to global)
CREATE OR REPLACE FUNCTION public.clear_feature_override(_restaurant_id uuid, _feature text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admin');
  END IF;

  DELETE FROM public.restaurant_feature_overrides
    WHERE restaurant_id = _restaurant_id AND feature_key = _feature;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'clear_feature_override', 'restaurant', _restaurant_id,
          jsonb_build_object('feature', _feature));

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 7. RPC: update global matrix cell
CREATE OR REPLACE FUNCTION public.set_matrix_feature(_feature text, _column text, _enabled boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only super admin');
  END IF;
  IF _column NOT IN ('free','pro','platinum','credit') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid column');
  END IF;

  EXECUTE format('UPDATE public.tier_feature_matrix SET %I = $1, updated_at = now() WHERE feature_key = $2', _column || '_enabled')
    USING _enabled, _feature;

  INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), 'set_matrix_feature', 'feature', NULL,
          jsonb_build_object('feature', _feature, 'column', _column, 'enabled', _enabled));

  RETURN jsonb_build_object('success', true);
END;
$$;