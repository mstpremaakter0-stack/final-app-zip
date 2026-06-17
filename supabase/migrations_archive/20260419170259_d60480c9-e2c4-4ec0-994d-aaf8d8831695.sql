
DROP POLICY IF EXISTS "Public view own greetings by phone" ON public.birthday_greetings_sent;
DROP POLICY IF EXISTS "Public mark in-app seen" ON public.birthday_greetings_sent;

-- Reads handled via SECURITY DEFINER RPC get_today_greetings; no broad SELECT policy needed for public.
-- Marking-as-seen handled via SECURITY DEFINER RPC mark_greeting_seen.
-- Owner & super admin policies remain.
