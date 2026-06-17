
-- Helper updated_at function (idempotent)
CREATE OR REPLACE FUNCTION public.set_updated_at_now()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.membership_tiers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#D4AF37',
  discount_percent NUMERIC NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 100),
  perks TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_membership_tiers_restaurant ON public.membership_tiers(restaurant_id);

CREATE TABLE public.customer_memberships (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  tier_id UUID NOT NULL REFERENCES public.membership_tiers(id) ON DELETE CASCADE,
  member_card_id TEXT NOT NULL UNIQUE,
  issued_by UUID,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, customer_phone)
);
CREATE INDEX idx_customer_memberships_phone ON public.customer_memberships(customer_phone);
CREATE INDEX idx_customer_memberships_restaurant ON public.customer_memberships(restaurant_id);

ALTER TABLE public.membership_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_memberships ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage tiers" ON public.membership_tiers
  FOR ALL USING (owns_restaurant(restaurant_id)) WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Public view active tiers" ON public.membership_tiers
  FOR SELECT USING (is_active = true);
CREATE POLICY "Super admin view all tiers" ON public.membership_tiers
  FOR SELECT USING (is_super_admin());

CREATE POLICY "Owner manage memberships" ON public.customer_memberships
  FOR ALL USING (owns_restaurant(restaurant_id)) WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view memberships" ON public.customer_memberships
  FOR SELECT USING (is_super_admin());

CREATE TRIGGER trg_membership_tiers_updated
  BEFORE UPDATE ON public.membership_tiers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();

CREATE TRIGGER trg_customer_memberships_updated
  BEFORE UPDATE ON public.customer_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();

CREATE OR REPLACE FUNCTION public.mask_phone_text(_phone TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _phone IS NULL OR length(_phone) < 5 THEN COALESCE(_phone, '')
    ELSE substring(_phone, 1, 2) || repeat('*', greatest(length(_phone) - 4, 1)) || substring(_phone, length(_phone) - 1)
  END;
$$;

CREATE OR REPLACE FUNCTION public.issue_membership_card(
  _restaurant_id UUID, _phone TEXT, _tier_id UUID,
  _expires_at TIMESTAMPTZ DEFAULT NULL, _notes TEXT DEFAULT NULL
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _tier RECORD; _card_id TEXT; _existing_id UUID; _normalized_phone TEXT;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'forbidden');
  END IF;
  _normalized_phone := regexp_replace(_phone, '\D', '', 'g');
  IF length(_normalized_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;
  SELECT * INTO _tier FROM membership_tiers WHERE id = _tier_id AND restaurant_id = _restaurant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'tier_not_found');
  END IF;
  _card_id := upper(substring(regexp_replace(_tier.name, '\s', '', 'g'), 1, 4)) || '-' ||
              upper(substring(md5(random()::text || clock_timestamp()::text), 1, 6));
  SELECT id INTO _existing_id FROM customer_memberships
    WHERE restaurant_id = _restaurant_id AND customer_phone = _normalized_phone;
  IF _existing_id IS NOT NULL THEN
    UPDATE customer_memberships
       SET tier_id = _tier_id, expires_at = _expires_at, notes = _notes,
           is_active = true, issued_by = auth.uid(), issued_at = now()
     WHERE id = _existing_id;
    RETURN jsonb_build_object('success', true, 'updated', true, 'membership_id', _existing_id);
  END IF;
  INSERT INTO customer_memberships (restaurant_id, customer_phone, tier_id, member_card_id, issued_by, expires_at, notes)
  VALUES (_restaurant_id, _normalized_phone, _tier_id, _card_id, auth.uid(), _expires_at, _notes)
  RETURNING id INTO _existing_id;
  RETURN jsonb_build_object('success', true, 'created', true, 'membership_id', _existing_id, 'card_id', _card_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_customer_memberships(_phone TEXT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _normalized TEXT;
BEGIN
  _normalized := regexp_replace(COALESCE(_phone, ''), '\D', '', 'g');
  IF length(_normalized) < 10 THEN RETURN '[]'::jsonb; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'membership_id', cm.id, 'restaurant_id', r.id, 'restaurant_name', r.name,
      'restaurant_slug', r.slug, 'restaurant_logo', r.logo_url,
      'tier_name', mt.name, 'tier_color', mt.color, 'discount_percent', mt.discount_percent,
      'perks', mt.perks, 'card_id', cm.member_card_id, 'issued_at', cm.issued_at,
      'expires_at', cm.expires_at, 'is_active', cm.is_active
    ) ORDER BY cm.issued_at DESC)
    FROM customer_memberships cm
    JOIN membership_tiers mt ON mt.id = cm.tier_id
    JOIN restaurants r ON r.id = cm.restaurant_id
    WHERE cm.customer_phone = _normalized AND cm.is_active = true
  ), '[]'::jsonb);
END; $$;

CREATE OR REPLACE FUNCTION public.get_membership_leaderboard(_viewer_phone TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _normalized_viewer TEXT;
BEGIN
  _normalized_viewer := regexp_replace(COALESCE(_viewer_phone, ''), '\D', '', 'g');
  RETURN COALESCE((
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT
        ROW_NUMBER() OVER (ORDER BY card_count DESC, last_issued ASC) AS rank,
        mask_phone_text(customer_phone) AS masked_phone,
        (customer_phone = _normalized_viewer AND length(_normalized_viewer) >= 10) AS is_me,
        card_count, gold_count, platinum_count
      FROM (
        SELECT cm.customer_phone, COUNT(*) AS card_count,
          COUNT(*) FILTER (WHERE lower(mt.name) LIKE '%gold%') AS gold_count,
          COUNT(*) FILTER (WHERE lower(mt.name) LIKE '%platinum%') AS platinum_count,
          MIN(cm.issued_at) AS last_issued
        FROM customer_memberships cm
        JOIN membership_tiers mt ON mt.id = cm.tier_id
        WHERE cm.is_active = true
        GROUP BY cm.customer_phone
        ORDER BY card_count DESC, MIN(cm.issued_at) ASC
        LIMIT 20
      ) sub
    ) t
  ), '[]'::jsonb);
END; $$;

CREATE OR REPLACE FUNCTION public.get_restaurant_top_spenders(_restaurant_id UUID, _viewer_phone TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _normalized_viewer TEXT;
BEGIN
  _normalized_viewer := regexp_replace(COALESCE(_viewer_phone, ''), '\D', '', 'g');
  RETURN COALESCE((
    SELECT jsonb_agg(row_to_json(t))
    FROM (
      SELECT
        ROW_NUMBER() OVER (ORDER BY total_spent DESC) AS rank,
        mask_phone_text(phone) AS masked_phone,
        (phone = _normalized_viewer AND length(_normalized_viewer) >= 10) AS is_me,
        total_spent, order_count
      FROM (
        SELECT COALESCE(o.loyalty_phone, o.customer_phone) AS phone,
          SUM(o.total) AS total_spent, COUNT(*) AS order_count
        FROM orders o
        WHERE o.restaurant_id = _restaurant_id
          AND COALESCE(o.loyalty_phone, o.customer_phone) IS NOT NULL
          AND o.status <> 'cancelled'
        GROUP BY COALESCE(o.loyalty_phone, o.customer_phone)
        ORDER BY SUM(o.total) DESC
        LIMIT 20
      ) sub
    ) t
  ), '[]'::jsonb);
END; $$;

CREATE OR REPLACE FUNCTION public.get_best_loyalty_discount(_restaurant_id UUID, _phone TEXT)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _normalized TEXT; _offer JSONB; _offer_pct NUMERIC := 0;
  _membership_pct NUMERIC := 0; _membership RECORD;
BEGIN
  _normalized := regexp_replace(COALESCE(_phone, ''), '\D', '', 'g');
  _offer := get_active_loyalty_offer(_restaurant_id);
  IF _offer IS NOT NULL AND (_offer ? 'discount_percent') THEN
    _offer_pct := COALESCE((_offer->>'discount_percent')::numeric, 0);
  END IF;
  IF length(_normalized) >= 10 THEN
    SELECT mt.name, mt.color, mt.discount_percent, cm.member_card_id
      INTO _membership
      FROM customer_memberships cm
      JOIN membership_tiers mt ON mt.id = cm.tier_id
     WHERE cm.restaurant_id = _restaurant_id
       AND cm.customer_phone = _normalized
       AND cm.is_active = true AND mt.is_active = true
       AND (cm.expires_at IS NULL OR cm.expires_at > now())
     ORDER BY mt.discount_percent DESC LIMIT 1;
    IF FOUND THEN _membership_pct := _membership.discount_percent; END IF;
  END IF;
  IF _membership_pct >= _offer_pct AND _membership_pct > 0 THEN
    RETURN jsonb_build_object('source', 'membership', 'discount_percent', _membership_pct,
      'tier_name', _membership.name, 'tier_color', _membership.color, 'card_id', _membership.member_card_id);
  ELSIF _offer_pct > 0 THEN
    RETURN jsonb_build_object('source', 'offer', 'discount_percent', _offer_pct, 'offer', _offer);
  ELSE
    RETURN jsonb_build_object('source', 'none', 'discount_percent', 0);
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.get_owner_membership_stats(_restaurant_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _total INT; _top RECORD;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) THEN
    RETURN jsonb_build_object('error', 'forbidden');
  END IF;
  SELECT COUNT(*) INTO _total FROM customer_memberships
   WHERE restaurant_id = _restaurant_id AND is_active = true;
  SELECT mask_phone_text(COALESCE(o.loyalty_phone, o.customer_phone)) AS masked_phone,
         SUM(o.total) AS total_spent
    INTO _top
    FROM orders o
   WHERE o.restaurant_id = _restaurant_id
     AND COALESCE(o.loyalty_phone, o.customer_phone) IS NOT NULL
     AND o.status <> 'cancelled'
   GROUP BY COALESCE(o.loyalty_phone, o.customer_phone)
   ORDER BY SUM(o.total) DESC LIMIT 1;
  RETURN jsonb_build_object(
    'total_members', _total,
    'top_customer_masked', COALESCE(_top.masked_phone, NULL),
    'top_customer_spent', COALESCE(_top.total_spent, 0)
  );
END; $$;
