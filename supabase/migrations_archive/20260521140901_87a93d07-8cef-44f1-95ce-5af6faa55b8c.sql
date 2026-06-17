
ALTER TABLE public.entry_users
  ADD COLUMN IF NOT EXISTS low_balance_threshold numeric NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS low_balance_notified_at timestamptz;

CREATE OR REPLACE FUNCTION public.release_stuck_entry_holds()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_released_count int := 0;
  v_total_amount numeric := 0;
  r RECORD;
BEGIN
  -- find every hold txn whose order is either cancelled,
  -- or stuck pending/confirmed without a rider for > 2 hours,
  -- and which has no matching hold_release or deduction yet.
  FOR r IN
    SELECT t.id AS txn_id,
           t.entry_user_id,
           t.amount,
           t.related_order_id,
           o.order_code,
           o.status,
           o.rider_id
      FROM public.entry_wallet_transactions t
      JOIN public.online_orders o ON o.id = t.related_order_id
     WHERE t.type = 'hold'
       AND t.status = 'approved'
       AND NOT EXISTS (
         SELECT 1 FROM public.entry_wallet_transactions x
          WHERE x.related_order_id = t.related_order_id
            AND x.type IN ('hold_release','deduction')
            AND x.status = 'approved'
       )
       AND (
         o.status = 'cancelled'::online_order_status
         OR (o.rider_id IS NULL
             AND o.status IN ('pending','confirmed','preparing','ready')
             AND o.created_at < now() - interval '2 hours')
       )
  LOOP
    UPDATE public.entry_users
       SET wallet_hold = GREATEST(0, COALESCE(wallet_hold, 0) - r.amount),
           updated_at = now()
     WHERE id = r.entry_user_id;

    INSERT INTO public.entry_wallet_transactions
      (entry_user_id, amount, type, status, note, related_order_id)
    VALUES
      (r.entry_user_id, r.amount, 'hold_release'::entry_txn_type, 'approved'::entry_txn_status,
       'Auto-release stuck hold ' || r.order_code, r.related_order_id);

    v_released_count := v_released_count + 1;
    v_total_amount := v_total_amount + r.amount;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'released_count', v_released_count,
    'total_amount', v_total_amount,
    'ran_at', now()
  );
END;
$$;
