GRANT INSERT ON public.entry_onboarding_applications TO anon, authenticated;
GRANT SELECT, UPDATE ON public.entry_onboarding_applications TO authenticated;
GRANT ALL ON public.entry_onboarding_applications TO service_role;