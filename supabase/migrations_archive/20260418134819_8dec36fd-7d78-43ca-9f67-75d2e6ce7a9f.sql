
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.upsell_rules (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  trigger_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  suggested_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  discount_percent NUMERIC NOT NULL DEFAULT 0,
  special_price NUMERIC,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT upsell_rules_no_self CHECK (trigger_item_id <> suggested_item_id),
  CONSTRAINT upsell_rules_unique UNIQUE (restaurant_id, trigger_item_id, suggested_item_id)
);

CREATE INDEX idx_upsell_rules_restaurant ON public.upsell_rules(restaurant_id);
CREATE INDEX idx_upsell_rules_trigger ON public.upsell_rules(trigger_item_id);

ALTER TABLE public.upsell_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage upsell rules"
  ON public.upsell_rules FOR ALL
  USING (public.owns_restaurant(restaurant_id))
  WITH CHECK (public.owns_restaurant(restaurant_id));

CREATE POLICY "Public view active upsell rules"
  ON public.upsell_rules FOR SELECT
  USING (is_active = TRUE);

CREATE TRIGGER trg_upsell_rules_updated
  BEFORE UPDATE ON public.upsell_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.get_upsell_suggestions(
  _restaurant_id UUID,
  _cart_item_ids UUID[]
)
RETURNS TABLE (
  rule_id UUID,
  suggested_item_id UUID,
  name TEXT,
  description TEXT,
  image TEXT,
  category TEXT,
  original_price NUMERIC,
  final_price NUMERIC,
  discount_percent NUMERIC,
  trigger_item_id UUID,
  trigger_name TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (mi.id)
    ur.id AS rule_id,
    mi.id AS suggested_item_id,
    mi.name,
    mi.description,
    mi.image,
    mi.category,
    mi.price AS original_price,
    CASE
      WHEN ur.special_price IS NOT NULL THEN ur.special_price
      WHEN ur.discount_percent > 0 THEN ROUND(mi.price * (100 - ur.discount_percent) / 100, 2)
      ELSE mi.price
    END AS final_price,
    ur.discount_percent,
    ur.trigger_item_id,
    tmi.name AS trigger_name
  FROM public.upsell_rules ur
  JOIN public.menu_items mi ON mi.id = ur.suggested_item_id AND mi.is_available = TRUE
  JOIN public.menu_items tmi ON tmi.id = ur.trigger_item_id
  WHERE ur.restaurant_id = _restaurant_id
    AND ur.is_active = TRUE
    AND ur.trigger_item_id = ANY(_cart_item_ids)
    AND ur.suggested_item_id <> ALL(_cart_item_ids)
  ORDER BY mi.id, ur.discount_percent DESC;
$$;
