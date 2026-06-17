
-- 1) Update counter trigger to also bump deliveries / earnings / cod
CREATE OR REPLACE FUNCTION public.update_rider_delivery_counters()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_expected_minutes int;
  v_payout numeric;
  v_commission numeric;
BEGIN
  IF NEW.rider_id IS NULL THEN RETURN NEW; END IF;

  -- Cancellation
  IF NEW.status = 'cancelled' AND (OLD.status IS DISTINCT FROM 'cancelled') THEN
    UPDATE riders SET cancelled_count = cancelled_count + 1 WHERE id = NEW.rider_id;
  END IF;

  -- Delivered: bump counters + late detection
  IF NEW.status = 'delivered' AND (OLD.status IS DISTINCT FROM 'delivered') THEN
    -- Ensure rider_payout is set; fallback to rider's commission_per_order
    IF NEW.rider_payout IS NULL OR NEW.rider_payout = 0 THEN
      SELECT commission_per_order INTO v_commission FROM riders WHERE id = NEW.rider_id;
      NEW.rider_payout := COALESCE(v_commission, 30);
    END IF;
    v_payout := COALESCE(NEW.rider_payout, 0);

    UPDATE riders
       SET total_deliveries     = total_deliveries + 1,
           total_earnings       = total_earnings + v_payout,
           total_cod_collected  = total_cod_collected
                                  + CASE WHEN NEW.payment_method = 'cod' THEN COALESCE(NEW.total, 0) ELSE 0 END,
           last_delivered_at    = COALESCE(NEW.delivered_at, now())
     WHERE id = NEW.rider_id;

    -- Late detection
    IF NEW.delivered_at IS NOT NULL AND NEW.rider_assigned_at IS NOT NULL THEN
      v_expected_minutes := COALESCE(NEW.rider_eta_minutes, 30) + 10;
      IF NEW.delivered_at > NEW.rider_assigned_at + (v_expected_minutes || ' minutes')::interval THEN
        NEW.was_late := true;
        UPDATE riders SET late_count = late_count + 1 WHERE id = NEW.rider_id;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 2) Backfill rider_payout where 0 on delivered orders (use rider's commission_per_order)
UPDATE public.online_orders o
   SET rider_payout = COALESCE(NULLIF(r.commission_per_order, 0), 30)
  FROM public.riders r
 WHERE o.rider_id = r.id
   AND o.status = 'delivered'
   AND (o.rider_payout IS NULL OR o.rider_payout = 0);

-- 3) Recompute rider counters from actual delivered orders (truth resync)
WITH agg AS (
  SELECT rider_id,
         COUNT(*) AS deliveries,
         COALESCE(SUM(rider_payout), 0) AS earnings,
         COALESCE(SUM(CASE WHEN payment_method = 'cod' THEN total ELSE 0 END), 0) AS cod_total,
         MAX(delivered_at) AS last_delivered
    FROM public.online_orders
   WHERE status = 'delivered' AND rider_id IS NOT NULL
   GROUP BY rider_id
)
UPDATE public.riders r
   SET total_deliveries    = agg.deliveries,
       total_earnings      = agg.earnings,
       total_cod_collected = agg.cod_total,
       last_delivered_at   = agg.last_delivered
  FROM agg
 WHERE r.id = agg.rider_id;

-- Riders with no delivered orders → zero out
UPDATE public.riders
   SET total_deliveries = 0, total_earnings = 0, total_cod_collected = 0
 WHERE id NOT IN (SELECT DISTINCT rider_id FROM public.online_orders WHERE status = 'delivered' AND rider_id IS NOT NULL);
