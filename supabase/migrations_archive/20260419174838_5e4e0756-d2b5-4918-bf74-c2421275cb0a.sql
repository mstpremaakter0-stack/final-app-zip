-- Helper trigger function (idempotent)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TABLE public.menu_item_addon_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  multi_select boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_addon_groups_menu_item ON public.menu_item_addon_groups(menu_item_id);

CREATE TABLE public.menu_item_addon_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.menu_item_addon_groups(id) ON DELETE CASCADE,
  name text NOT NULL,
  extra_price numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_addon_options_group ON public.menu_item_addon_options(group_id);

CREATE TABLE public.order_item_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  addon_option_id uuid REFERENCES public.menu_item_addon_options(id) ON DELETE SET NULL,
  name text NOT NULL,
  extra_price numeric NOT NULL DEFAULT 0,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_order_item_addons_oi ON public.order_item_addons(order_item_id);

ALTER TABLE public.menu_item_addon_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_addon_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_item_addons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage addon groups" ON public.menu_item_addon_groups
  FOR ALL USING (EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND owns_restaurant(mi.restaurant_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND owns_restaurant(mi.restaurant_id)));
CREATE POLICY "Public view addon groups" ON public.menu_item_addon_groups FOR SELECT USING (true);

CREATE POLICY "Owner manage addon options" ON public.menu_item_addon_options
  FOR ALL USING (EXISTS (
    SELECT 1 FROM public.menu_item_addon_groups g
    JOIN public.menu_items mi ON mi.id = g.menu_item_id
    WHERE g.id = group_id AND owns_restaurant(mi.restaurant_id)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.menu_item_addon_groups g
    JOIN public.menu_items mi ON mi.id = g.menu_item_id
    WHERE g.id = group_id AND owns_restaurant(mi.restaurant_id)));
CREATE POLICY "Public view addon options" ON public.menu_item_addon_options FOR SELECT USING (is_active = true);

CREATE POLICY "Anyone insert order item addons" ON public.order_item_addons FOR INSERT WITH CHECK (true);
CREATE POLICY "Owner view order item addons" ON public.order_item_addons FOR SELECT USING (EXISTS (
  SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
  WHERE oi.id = order_item_id AND owns_restaurant(o.restaurant_id)));
CREATE POLICY "Public view order item addons" ON public.order_item_addons FOR SELECT USING (true);

CREATE TRIGGER trg_addon_groups_updated_at
  BEFORE UPDATE ON public.menu_item_addon_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();