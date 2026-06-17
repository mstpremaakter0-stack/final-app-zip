
-- =====================================================================
-- Cost optimization: auto-cleanup of old data + helpful partial indexes
-- =====================================================================

-- 1. Cleanup function (security definer; only callable internally via cron)
CREATE OR REPLACE FUNCTION public.cleanup_old_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pings int := 0;
  v_calls int := 0;
  v_spins int := 0;
  v_admin int := 0;
BEGIN
  -- customer_location_pings older than 7 days
  DELETE FROM public.customer_location_pings
  WHERE created_at < now() - interval '7 days';
  GET DIAGNOSTICS v_pings = ROW_COUNT;

  -- waiter_calls that are done/acknowledged older than 30 days
  DELETE FROM public.waiter_calls
  WHERE status IN ('done','acknowledged')
    AND created_at < now() - interval '30 days';
  GET DIAGNOSTICS v_calls = ROW_COUNT;

  -- spin_results older than 90 days, only if not pending verification
  DELETE FROM public.spin_results
  WHERE created_at < now() - interval '90 days'
    AND status IN ('lost','redeemed','rejected','verified');
  GET DIAGNOSTICS v_spins = ROW_COUNT;

  -- admin_actions older than 365 days
  DELETE FROM public.admin_actions
  WHERE created_at < now() - interval '365 days';
  GET DIAGNOSTICS v_admin = ROW_COUNT;

  RETURN jsonb_build_object(
    'pings_deleted', v_pings,
    'waiter_calls_deleted', v_calls,
    'spin_results_deleted', v_spins,
    'admin_actions_deleted', v_admin,
    'ran_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_old_data() FROM PUBLIC, anon, authenticated;

-- 2. Schedule daily at 03:15 UTC (low-traffic window)
DO $$
BEGIN
  -- Drop existing job if present (safe re-run)
  PERFORM cron.unschedule('cleanup-old-data-daily')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-data-daily'
  );
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'cleanup-old-data-daily',
  '15 3 * * *',
  $$ SELECT public.cleanup_old_data(); $$
);

-- 3. Helpful partial indexes (cheap; skip already-existing ones)
CREATE INDEX IF NOT EXISTS idx_orders_active_status
  ON public.orders (restaurant_id, created_at DESC)
  WHERE status IN ('pending','confirmed','preparing','ready');

CREATE INDEX IF NOT EXISTS idx_waiter_calls_pending
  ON public.waiter_calls (restaurant_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_customer_location_pings_recent
  ON public.customer_location_pings (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_actions_created
  ON public.admin_actions (created_at DESC);
