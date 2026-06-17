CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.bogo_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  trigger_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  free_item_id UUID NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  trigger_quantity INTEGER NOT NULL DEFAULT 1 CHECK (trigger_quantity > 0),
  discount_percent NUMERIC NOT NULL DEFAULT 100 CHECK (discount_percent > 0 AND discount_percent <= 100),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_bogo_rules_restaurant ON public.bogo_rules(restaurant_id, is_active);
CREATE INDEX idx_bogo_rules_trigger ON public.bogo_rules(trigger_item_id);

ALTER TABLE public.bogo_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage bogo rules" ON public.bogo_rules FOR ALL
USING (owns_restaurant(restaurant_id)) WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Public view active bogo rules" ON public.bogo_rules FOR SELECT
USING (is_active = true);

CREATE POLICY "Super admin view bogo rules" ON public.bogo_rules FOR SELECT
USING (is_super_admin());

CREATE TRIGGER trg_bogo_rules_updated_at
BEFORE UPDATE ON public.bogo_rules
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();