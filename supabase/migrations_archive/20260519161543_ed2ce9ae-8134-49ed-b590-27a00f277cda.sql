
DROP VIEW IF EXISTS public.rider_performance_summary;
CREATE VIEW public.rider_performance_summary
WITH (security_invoker = true)
AS
SELECT
  r.id AS rider_id,
  r.name,
  r.rating,
  r.total_ratings,
  r.total_deliveries,
  r.accepted_count,
  r.rejected_count,
  r.expired_count,
  r.cancelled_count,
  r.late_count,
  CASE
    WHEN (r.accepted_count + r.rejected_count + r.expired_count) = 0 THEN NULL
    ELSE ROUND(100.0 * r.accepted_count / (r.accepted_count + r.rejected_count + r.expired_count), 1)
  END AS acceptance_rate_pct,
  CASE
    WHEN r.total_deliveries = 0 THEN NULL
    ELSE ROUND(100.0 * r.late_count / r.total_deliveries, 1)
  END AS late_rate_pct,
  CASE
    WHEN r.total_deliveries = 0 THEN NULL
    ELSE ROUND(100.0 * r.cancelled_count / (r.cancelled_count + r.total_deliveries), 1)
  END AS cancellation_rate_pct
FROM public.riders r;

GRANT SELECT ON public.rider_performance_summary TO authenticated;
