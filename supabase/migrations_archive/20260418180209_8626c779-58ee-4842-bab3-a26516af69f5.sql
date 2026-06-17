
-- 1. loyalty_offers table
CREATE TABLE public.loyalty_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  discount_percent NUMERIC NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_discount_amount NUMERIC,
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_loyalty_offers_restaurant ON public.loyalty_offers(restaurant_id, is_active);

ALTER TABLE public.loyalty_offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view active loyalty offers"
  ON public.loyalty_offers FOR SELECT
  USING (is_active = true);

CREATE POLICY "Owner manage loyalty offers"
  ON public.loyalty_offers FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view all loyalty offers"
  ON public.loyalty_offers FOR SELECT
  USING (is_super_admin());

-- timestamp trigger
CREATE OR REPLACE FUNCTION public.touch_loyalty_offers()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_touch_loyalty_offers
  BEFORE UPDATE ON public.loyalty_offers
  FOR EACH ROW EXECUTE FUNCTION public.touch_loyalty_offers();

-- 2. orders columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS loyalty_offer_id UUID REFERENCES public.loyalty_offers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS loyalty_offer_discount NUMERIC NOT NULL DEFAULT 0;

-- 3. Public RPC: best active offer for restaurant
CREATE OR REPLACE FUNCTION public.get_active_loyalty_offer(_restaurant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _offer RECORD;
BEGIN
  SELECT id, title, description, discount_percent, min_order_amount, max_discount_amount, start_at, end_at
  INTO _offer
  FROM public.loyalty_offers
  WHERE restaurant_id = _restaurant_id
    AND is_active = true
    AND (start_at IS NULL OR start_at <= now())
    AND (end_at IS NULL OR end_at >= now())
  ORDER BY discount_percent DESC, created_at DESC
  LIMIT 1;

  IF _offer.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_active_offer');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'id', _offer.id,
    'title', _offer.title,
    'description', _offer.description,
    'discount_percent', _offer.discount_percent,
    'min_order_amount', _offer.min_order_amount,
    'max_discount_amount', _offer.max_discount_amount,
    'start_at', _offer.start_at,
    'end_at', _offer.end_at
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_loyalty_offer(UUID) TO anon, authenticated;

-- 4. Super admin: log/analytics for all loyalty offers usage
CREATE OR REPLACE FUNCTION public.admin_loyalty_offers_log()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result JSONB;
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'forbidden');
  END IF;

  SELECT jsonb_build_object(
    'success', true,
    'offers', COALESCE(jsonb_agg(row_data ORDER BY total_discount DESC NULLS LAST), '[]'::jsonb)
  ) INTO _result
  FROM (
    SELECT jsonb_build_object(
      'offer_id', lo.id,
      'title', lo.title,
      'discount_percent', lo.discount_percent,
      'is_active', lo.is_active,
      'restaurant_id', lo.restaurant_id,
      'restaurant_name', r.name,
      'restaurant_slug', r.slug,
      'created_at', lo.created_at,
      'use_count', COALESCE(stats.use_count, 0),
      'total_discount', COALESCE(stats.total_discount, 0),
      'unique_customers', COALESCE(stats.unique_customers, 0)
    ) AS row_data,
    COALESCE(stats.total_discount, 0) AS total_discount
    FROM public.loyalty_offers lo
    LEFT JOIN public.restaurants r ON r.id = lo.restaurant_id
    LEFT JOIN (
      SELECT
        loyalty_offer_id,
        COUNT(*) AS use_count,
        SUM(loyalty_offer_discount) AS total_discount,
        COUNT(DISTINCT loyalty_phone) AS unique_customers
      FROM public.orders
      WHERE loyalty_offer_id IS NOT NULL
      GROUP BY loyalty_offer_id
    ) stats ON stats.loyalty_offer_id = lo.id
  ) sub;

  RETURN _result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_loyalty_offers_log() TO authenticated;
