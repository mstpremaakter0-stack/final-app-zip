-- Generic trigger function (inline since no shared one exists)
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================
-- 1. WELCOME / VIP SETTINGS
-- ============================================
CREATE TABLE IF NOT EXISTS public.restaurant_loyalty_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE,
  welcome_enabled boolean NOT NULL DEFAULT false,
  welcome_discount_percent numeric NOT NULL DEFAULT 10,
  vip_enabled boolean NOT NULL DEFAULT false,
  vip_order_threshold integer NOT NULL DEFAULT 5,
  vip_window_days integer NOT NULL DEFAULT 30,
  vip_discount_percent numeric NOT NULL DEFAULT 15,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurant_loyalty_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage loyalty settings"
  ON public.restaurant_loyalty_settings FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Public view loyalty settings"
  ON public.restaurant_loyalty_settings FOR SELECT
  USING (true);

CREATE TRIGGER trg_loyalty_settings_updated
  BEFORE UPDATE ON public.restaurant_loyalty_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- 2. FLASH SALES
-- ============================================
CREATE TABLE IF NOT EXISTS public.flash_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  title text NOT NULL DEFAULT 'Flash Sale',
  discount_percent numeric NOT NULL DEFAULT 50,
  scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('all','selected')),
  selected_item_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  start_at timestamptz NOT NULL DEFAULT now(),
  end_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_flash_sales_restaurant_active ON public.flash_sales (restaurant_id, is_active, end_at);

ALTER TABLE public.flash_sales ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage flash sales"
  ON public.flash_sales FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Public view active flash sales"
  ON public.flash_sales FOR SELECT
  USING (is_active = true AND start_at <= now() AND end_at >= now());

CREATE POLICY "Super admin view flash sales"
  ON public.flash_sales FOR SELECT
  USING (is_super_admin());

CREATE TRIGGER trg_flash_sales_updated
  BEFORE UPDATE ON public.flash_sales
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- 3. COMBO DEALS
-- ============================================
CREATE TABLE IF NOT EXISTS public.combo_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  image text,
  special_price numeric NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.combo_deal_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  combo_id uuid NOT NULL REFERENCES public.combo_deals(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_combo_deal_items_combo ON public.combo_deal_items (combo_id);

ALTER TABLE public.combo_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_deal_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage combo deals"
  ON public.combo_deals FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Public view active combos"
  ON public.combo_deals FOR SELECT
  USING (is_active = true);

CREATE POLICY "Super admin view combos"
  ON public.combo_deals FOR SELECT
  USING (is_super_admin());

CREATE POLICY "Owner manage combo items"
  ON public.combo_deal_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.combo_deals cd
    WHERE cd.id = combo_deal_items.combo_id AND owns_restaurant(cd.restaurant_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.combo_deals cd
    WHERE cd.id = combo_deal_items.combo_id AND owns_restaurant(cd.restaurant_id)
  ));

CREATE POLICY "Public view combo items"
  ON public.combo_deal_items FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.combo_deals cd
    WHERE cd.id = combo_deal_items.combo_id AND cd.is_active = true
  ));

CREATE TRIGGER trg_combo_deals_updated
  BEFORE UPDATE ON public.combo_deals
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============================================
-- 4. CUSTOMER ORDER COUNT HELPER (for VIP detection)
-- ============================================
CREATE OR REPLACE FUNCTION public.get_customer_order_count(
  _phone text,
  _restaurant_id uuid,
  _days integer DEFAULT 30
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer
  FROM public.orders
  WHERE restaurant_id = _restaurant_id
    AND (customer_phone = _phone OR loyalty_phone = _phone)
    AND created_at >= now() - (_days || ' days')::interval
    AND status NOT IN ('cancelled');
$$;

GRANT EXECUTE ON FUNCTION public.get_customer_order_count(text, uuid, integer) TO anon, authenticated;