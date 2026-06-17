
-- Phase D: auto-reassign if assigned rider goes offline/stale before pickup
CREATE OR REPLACE FUNCTION public.rider_auto_reassign_stale()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_count int := 0;
BEGIN
  WITH stale AS (
    SELECT o.id, o.rider_id
    FROM public.online_orders o
    JOIN public.riders r ON r.id = o.rider_id
    WHERE o.rider_id IS NOT NULL
      AND o.fulfillment_type = 'delivery'
      AND o.status IN ('confirmed','preparing','ready')
      AND (
        r.is_online = false
        OR COALESCE(r.last_ping_at, r.location_updated_at, r.updated_at)
             < now() - interval '2 minutes'
      )
  ),
  upd AS (
    UPDATE public.online_orders o
       SET rider_id = NULL,
           rider_assigned_at = NULL,
           rider_eta_minutes = NULL
      FROM stale s
     WHERE o.id = s.id
     RETURNING o.id
  )
  SELECT count(*) INTO v_count FROM upd;

  -- Expire any pending requests for those orders so dispatch can re-pick cleanly
  UPDATE public.rider_order_requests rr
     SET status = 'expired', responded_at = now()
   WHERE rr.status = 'pending'
     AND rr.online_order_id IN (
       SELECT id FROM public.online_orders
        WHERE rider_id IS NULL
          AND status IN ('confirmed','preparing','ready')
          AND fulfillment_type = 'delivery'
     );

  RETURN v_count;
END;
$$;

-- Hook into background tick
CREATE OR REPLACE FUNCTION public.rider_dispatch_background_tick()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_off int; v_reassigned int; v_tick jsonb;
BEGIN
  v_off := public.mark_stale_riders_offline();
  v_reassigned := public.rider_auto_reassign_stale();
  v_tick := public.rider_dispatch_tick();
  RETURN jsonb_build_object(
    'offline_marked', v_off,
    'reassigned', v_reassigned,
    'tick', v_tick
  );
END;
$$;
