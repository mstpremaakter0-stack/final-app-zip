-- Make restaurants_public readable by anon/auth without exposing the underlying restaurants table.
-- security_invoker=true was forcing anon to need SELECT grant on restaurants, causing
-- "permission denied for table restaurants" on the customer menu page.
ALTER VIEW public.restaurants_public SET (security_invoker = false);

-- Ensure anon + authenticated can read the safe view
GRANT SELECT ON public.restaurants_public TO anon, authenticated;