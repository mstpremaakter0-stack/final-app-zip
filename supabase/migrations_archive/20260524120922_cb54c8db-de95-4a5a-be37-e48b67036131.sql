DROP POLICY IF EXISTS "Admins manage push campaigns" ON public.push_campaigns;
CREATE POLICY "Admins manage push campaigns"
ON public.push_campaigns
FOR ALL
USING (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_role(auth.uid(), 'super_admin'::app_role));