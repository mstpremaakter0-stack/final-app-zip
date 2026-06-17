DROP POLICY IF EXISTS "Admins manage online coupons" ON public.online_coupons;
CREATE POLICY "Super admins manage online coupons"
ON public.online_coupons FOR ALL
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS "Admins manage admin coupon selections" ON public.restaurant_admin_coupons;
CREATE POLICY "Super admins manage admin coupon selections"
ON public.restaurant_admin_coupons FOR ALL
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));