
-- 1) Auto commission ledger entry when an order is delivered
CREATE OR REPLACE FUNCTION public.auto_insert_cod_ledger_on_delivery()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_commission numeric(10,2);
  v_amount numeric(10,2);
  v_is_cod boolean;
BEGIN
  -- Only when status transitions TO 'delivered' from anything else
  IF NEW.status <> 'delivered' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'delivered' THEN RETURN NEW; END IF;
  IF NEW.rider_id IS NULL THEN RETURN NEW; END IF;

  -- Skip if ledger entry already exists (uniq_cod_order)
  IF EXISTS (SELECT 1 FROM public.rider_cod_ledger WHERE online_order_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_is_cod := COALESCE(NEW.payment_method::text, 'cod') = 'cod';

  -- Rider's commission: prefer order's rider_payout (set at dispatch), fallback to rider's per-order rate
  SELECT COALESCE(NEW.rider_payout, r.commission_per_order, 0)::numeric(10,2)
    INTO v_commission
  FROM public.riders r WHERE r.id = NEW.rider_id;

  -- COD collected: only the total when payment_method = cod; otherwise zero (digital already paid)
  v_amount := CASE WHEN v_is_cod THEN COALESCE(NEW.total, 0)::numeric(10,2) ELSE 0 END;

  -- Only insert ledger row if there's something to track (commission > 0 OR cod collected)
  IF v_amount > 0 OR v_commission > 0 THEN
    INSERT INTO public.rider_cod_ledger (rider_id, online_order_id, amount, earning, collected_at, notes)
    VALUES (
      NEW.rider_id,
      NEW.id,
      v_amount,
      v_commission,
      now(),
      CASE WHEN NOT v_is_cod THEN 'auto: digital pay — earning only' ELSE 'auto: delivered' END
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_cod_ledger ON public.online_orders;
CREATE TRIGGER trg_auto_cod_ledger
AFTER INSERT OR UPDATE OF status ON public.online_orders
FOR EACH ROW EXECUTE FUNCTION public.auto_insert_cod_ledger_on_delivery();

-- 2) Performance-weighted dispatch: rating + acceptance rate as secondary sort
CREATE OR REPLACE FUNCTION public.find_nearest_available_rider(p_restaurant_id uuid)
RETURNS TABLE(rider_id uuid, dist numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r_lat numeric;
  r_lng numeric;
BEGIN
  SELECT latitude, longitude INTO r_lat, r_lng
  FROM public.restaurants WHERE id = p_restaurant_id;

  IF r_lat IS NULL OR r_lng IS NULL THEN RETURN; END IF;

  RETURN QUERY
  WITH candidates AS (
    SELECT r.id,
      (6371 * acos(least(1, greatest(-1,
        cos(radians(r_lat)) * cos(radians(r.current_lat)) *
        cos(radians(r.current_lng) - radians(r_lng)) +
        sin(radians(r_lat)) * sin(radians(r.current_lat))
      ))))::numeric AS d,
      COALESCE(r.rating, 5.0)::numeric AS rating,
      CASE
        WHEN (COALESCE(r.accepted_count,0) + COALESCE(r.rejected_count,0) + COALESCE(r.expired_count,0)) = 0
          THEN 1.0
        ELSE COALESCE(r.accepted_count,0)::numeric /
             NULLIF((COALESCE(r.accepted_count,0) + COALESCE(r.rejected_count,0) + COALESCE(r.expired_count,0))::numeric, 0)
      END AS accept_rate
    FROM public.riders r
    WHERE r.is_online IS TRUE
      AND r.is_active IS TRUE
      AND r.verification_status = 'approved'
      AND r.current_lat IS NOT NULL
      AND r.current_lng IS NOT NULL
      AND COALESCE(r.wallet_balance, 0) >= 0
      AND COALESCE(r.location_updated_at, r.last_ping_at, now()) > now() - interval '5 minutes'
  )
  SELECT c.id, c.d
  FROM candidates c
  -- Bucket distance into 0.5km bands; within a band, prefer higher rating × accept_rate
  ORDER BY floor(c.d * 2) ASC,
           (c.rating * 0.7 + c.accept_rate * 5 * 0.3) DESC,
           c.d ASC
  LIMIT 1;
END;
$$;
