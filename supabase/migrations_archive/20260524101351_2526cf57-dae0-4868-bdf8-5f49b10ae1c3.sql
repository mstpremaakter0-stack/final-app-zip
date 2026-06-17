-- 1) Fix Security Definer View
ALTER VIEW public.restaurants_public SET (security_invoker = on);

-- 2) Tighten customer_preferences (force RPC-only writes)
DROP POLICY IF EXISTS "Insert prefs via RPC" ON public.customer_preferences;
DROP POLICY IF EXISTS "Update prefs via RPC" ON public.customer_preferences;
-- Note: SECURITY DEFINER RPC `upsert_customer_preferences` bypasses RLS already.
-- Removing client-direct write policies prevents abuse without breaking the RPC.

-- 3) Leaderboard RPC — DB-side aggregation, top-N only
CREATE OR REPLACE FUNCTION public.get_rider_leaderboard(
  p_range text DEFAULT 'week',
  p_limit int DEFAULT 10
)
RETURNS TABLE (
  rider_id uuid,
  name text,
  deliveries bigint,
  earnings numeric,
  rank bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH agg AS (
    SELECT
      l.rider_id,
      COUNT(*)::bigint AS deliveries,
      COALESCE(SUM(l.earning), 0)::numeric AS earnings
    FROM public.rider_cod_ledger l
    WHERE
      CASE
        WHEN p_range = 'week'  THEN l.collected_at >= now() - interval '7 days'
        WHEN p_range = 'month' THEN l.collected_at >= now() - interval '30 days'
        ELSE TRUE
      END
    GROUP BY l.rider_id
  ),
  ranked AS (
    SELECT
      a.rider_id,
      r.name,
      a.deliveries,
      a.earnings,
      ROW_NUMBER() OVER (ORDER BY a.deliveries DESC, a.earnings DESC)::bigint AS rank
    FROM agg a
    JOIN public.riders r ON r.id = a.rider_id
    WHERE r.is_active = true
  )
  SELECT rider_id, name, deliveries, earnings, rank
  FROM ranked
  ORDER BY rank
  LIMIT GREATEST(1, LEAST(p_limit, 100));
$$;

GRANT EXECUTE ON FUNCTION public.get_rider_leaderboard(text, int) TO authenticated, anon;