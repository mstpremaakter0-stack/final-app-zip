CREATE OR REPLACE FUNCTION public.review_entry_wallet_transaction(
  _tx_id uuid,
  _approve boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx public.entry_wallet_transactions%ROWTYPE;
  v_new_status public.entry_txn_status;
  v_balance numeric;
BEGIN
  IF NOT (public.is_super_admin() OR public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT * INTO v_tx
  FROM public.entry_wallet_transactions
  WHERE id = _tx_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recharge request not found';
  END IF;

  IF v_tx.type <> 'recharge' THEN
    RAISE EXCEPTION 'Only recharge requests can be reviewed';
  END IF;

  IF v_tx.status <> 'pending' THEN
    RAISE EXCEPTION 'This request is already reviewed';
  END IF;

  v_new_status := CASE WHEN _approve THEN 'approved'::public.entry_txn_status ELSE 'rejected'::public.entry_txn_status END;

  UPDATE public.entry_wallet_transactions
  SET status = v_new_status,
      updated_at = now()
  WHERE id = _tx_id;

  SELECT wallet_balance INTO v_balance
  FROM public.entry_users
  WHERE id = v_tx.entry_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'approved', _approve,
    'entry_user_id', v_tx.entry_user_id,
    'new_balance', v_balance
  );
END;
$$;