-- Grant SELECT on platform_ads to anon and authenticated roles.
-- Without this, the RLS "Public view active ads" policy has no effect
-- because unauthenticated (anon) visitors cannot read the table at all.
GRANT SELECT ON public.platform_ads TO anon, authenticated;
