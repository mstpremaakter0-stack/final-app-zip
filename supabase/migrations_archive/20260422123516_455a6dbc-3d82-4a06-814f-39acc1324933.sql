-- Restore base table SELECT privilege so security_invoker view (restaurants_public)
-- can read rows for anon/authenticated. Row-level filtering still enforced by RLS,
-- and column-level privacy still enforced by the public view's column list.
GRANT SELECT ON public.restaurants TO anon, authenticated;