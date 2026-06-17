-- Fix admin_platform_totals: include online_orders in all counts
CREATE OR REPLACE FUNCTION public.admin_platform_totals()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN jsonb_build_object(
    'orders',
      (SELECT count(*) FROM orders WHERE status <> 'cancelled') +
      (SELECT count(*) FROM online_orders WHERE status <> 'cancelled'),
    'revenue',
      COALESCE((SELECT sum(total) FROM orders WHERE status <> 'cancelled'), 0) +
      COALESCE((SELECT sum(total) FROM online_orders WHERE status <> 'cancelled'), 0),
    'platform_fee',
      COALESCE((SELECT sum(platform_fee) FROM orders WHERE status <> 'cancelled'), 0) +
      COALESCE((SELECT sum(platform_fee) FROM online_orders WHERE status <> 'cancelled'), 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_platform_totals() TO authenticated;


-- Fix admin_rider_online_stats: standardise payout status to 'paid' (not 'completed')
CREATE OR REPLACE FUNCTION public.admin_rider_online_stats()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
  month_start timestamptz := date_trunc('month', now());
BEGIN
  IF NOT (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT jsonb_build_object(
    'riders_total',         (SELECT count(*) FROM riders),
    'riders_active',        (SELECT count(*) FROM riders WHERE is_active),
    'riders_online',        (SELECT count(*) FROM riders WHERE is_online AND is_active),
    'riders_approved',      (SELECT count(*) FROM riders WHERE verification_status = 'approved'),
    'riders_pending',       (SELECT count(*) FROM riders WHERE verification_status = 'pending'),
    'rider_wallet_owed',    COALESCE((SELECT sum(wallet_balance) FROM riders WHERE wallet_balance > 0), 0),
    'rider_total_earnings', COALESCE((SELECT sum(total_earnings) FROM riders), 0),
    'rider_total_deliveries', COALESCE((SELECT sum(total_deliveries) FROM riders), 0),
    'cod_unsettled',        COALESCE((SELECT sum(amount) FROM rider_cod_ledger WHERE settled_at IS NULL), 0),
    'cod_collected_total',  COALESCE((SELECT sum(amount) FROM rider_cod_ledger), 0),
    'cod_collected_month',  COALESCE((SELECT sum(amount) FROM rider_cod_ledger WHERE collected_at >= month_start), 0),
    'rider_payout_pending_count',  (SELECT count(*) FROM rider_settlement_requests WHERE status = 'pending'),
    'rider_payout_pending_amount', COALESCE((SELECT sum(amount) FROM rider_settlement_requests WHERE status = 'pending'), 0),
    'rider_payout_paid_month',     COALESCE((SELECT sum(amount) FROM rider_settlement_requests WHERE status IN ('approved','paid','completed') AND resolved_at >= month_start), 0),

    'owner_payout_pending_count',  (SELECT count(*) FROM owner_settlement_requests WHERE status = 'pending'),
    'owner_payout_pending_amount', COALESCE((SELECT sum(amount) FROM owner_settlement_requests WHERE status = 'pending'), 0),
    'owner_payout_paid_month',     COALESCE((SELECT sum(amount) FROM owner_settlement_requests WHERE status IN ('approved','paid','completed') AND resolved_at >= month_start), 0),

    'online_orders_total',          (SELECT count(*) FROM online_orders),
    'online_orders_active',         (SELECT count(*) FROM online_orders WHERE status NOT IN ('delivered','cancelled','refunded')),
    'online_orders_delivered',      (SELECT count(*) FROM online_orders WHERE status = 'delivered'),
    'online_orders_pending_assign', (SELECT count(*) FROM online_orders WHERE rider_id IS NULL AND status NOT IN ('delivered','cancelled','refunded')),
    'online_orders_today',          (SELECT count(*) FROM online_orders WHERE created_at >= date_trunc('day', now())),
    'online_orders_month',          (SELECT count(*) FROM online_orders WHERE created_at >= month_start),
    'online_gmv_month',             COALESCE((SELECT sum(total) FROM online_orders WHERE created_at >= month_start AND status = 'delivered'), 0),
    'online_platform_fee_month',    COALESCE((SELECT sum(platform_fee) FROM online_orders WHERE created_at >= month_start AND status = 'delivered'), 0),
    'online_delivery_fee_month',    COALESCE((SELECT sum(delivery_fee) FROM online_orders WHERE created_at >= month_start AND status = 'delivered'), 0),
    'online_cod_outstanding',       COALESCE((SELECT sum(total) FROM online_orders WHERE payment_method = 'cod' AND status = 'delivered' AND payment_received = false), 0)
  ) INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_rider_online_stats() TO authenticated;
