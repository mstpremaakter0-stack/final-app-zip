
CREATE TABLE IF NOT EXISTS public.online_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE,
  created_by_admin BOOLEAN NOT NULL DEFAULT false,
  title TEXT NOT NULL,
  code TEXT,
  discount_type TEXT NOT NULL DEFAULT 'flat',
  discount_value NUMERIC NOT NULL DEFAULT 0,
  min_order_amount NUMERIC NOT NULL DEFAULT 0,
  max_discount_amount NUMERIC,
  usage_limit INTEGER,
  used_count INTEGER NOT NULL DEFAULT 0,
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_coupons_rest ON public.online_coupons(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_online_coupons_admin ON public.online_coupons(created_by_admin) WHERE created_by_admin = true;

ALTER TABLE public.online_coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active online coupons"
ON public.online_coupons FOR SELECT
USING (is_active = true);

CREATE POLICY "Admins manage online coupons"
ON public.online_coupons FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Owner manages own online coupons"
ON public.online_coupons FOR ALL
USING (
  restaurant_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = online_coupons.restaurant_id AND r.owner_id = auth.uid()
  )
)
WITH CHECK (
  restaurant_id IS NOT NULL
  AND created_by_admin = false
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = online_coupons.restaurant_id AND r.owner_id = auth.uid()
  )
);

CREATE TRIGGER online_coupons_set_updated_at
BEFORE UPDATE ON public.online_coupons
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.restaurant_admin_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  coupon_id UUID NOT NULL REFERENCES public.online_coupons(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, coupon_id)
);

ALTER TABLE public.restaurant_admin_coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view admin coupon links"
ON public.restaurant_admin_coupons FOR SELECT USING (true);

CREATE POLICY "Owner manages own admin coupon selections"
ON public.restaurant_admin_coupons FOR ALL
USING (
  EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_admin_coupons.restaurant_id AND r.owner_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_admin_coupons.restaurant_id AND r.owner_id = auth.uid())
);

CREATE POLICY "Admins manage admin coupon selections"
ON public.restaurant_admin_coupons FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS online_min_order_enforced BOOLEAN NOT NULL DEFAULT false;
