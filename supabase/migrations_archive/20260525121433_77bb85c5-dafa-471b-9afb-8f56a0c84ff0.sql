
-- Helper: strip per-app aliases (+online / +rider / +entry) from local part
CREATE OR REPLACE FUNCTION public._strip_email_alias(p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_email IS NULL OR position('@' in p_email) = 0 THEN lower(coalesce(p_email,''))
    ELSE lower(
      regexp_replace(split_part(p_email, '@', 1), '\+(online|rider|entry)$', '', 'i')
      || '@' || split_part(p_email, '@', 2)
    )
  END;
$$;

-- Main RPC: link historical customer data to the current auth user, matched by base email
CREATE OR REPLACE FUNCTION public.link_online_history_to_current_user()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_base text;
  v_old_ids uuid[];
  v_counts jsonb := '{}'::jsonb;
  v_n integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'no_email');
  END IF;

  v_base := public._strip_email_alias(v_email);

  -- Find OTHER auth user ids whose base email matches (across +online/+rider/+entry variants AND raw)
  SELECT array_agg(id) INTO v_old_ids
  FROM auth.users
  WHERE id <> v_uid
    AND public._strip_email_alias(email) = v_base;

  IF v_old_ids IS NULL OR array_length(v_old_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'linked', 0);
  END IF;

  -- Reassign customer-side data
  UPDATE public.online_orders          SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('online_orders', v_n);
  UPDATE public.customer_addresses     SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('customer_addresses', v_n);
  UPDATE public.customer_wishlists     SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('customer_wishlists', v_n);
  UPDATE public.online_order_reviews   SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('online_order_reviews', v_n);
  UPDATE public.customer_feedback      SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('customer_feedback', v_n);
  UPDATE public.scheduled_notifications SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('scheduled_notifications', v_n);
  UPDATE public.push_subscriptions     SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('push_subscriptions', v_n);
  UPDATE public.user_devices           SET user_id = v_uid WHERE user_id = ANY(v_old_ids); GET DIAGNOSTICS v_n = ROW_COUNT; v_counts := v_counts || jsonb_build_object('user_devices', v_n);

  -- Merge customer_user_profiles: delete orphaned duplicate rows for old uids so current row remains canonical
  DELETE FROM public.customer_user_profiles WHERE user_id = ANY(v_old_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_counts := v_counts || jsonb_build_object('customer_user_profiles_removed', v_n);

  RETURN jsonb_build_object(
    'ok', true,
    'linked_from', array_length(v_old_ids, 1),
    'counts', v_counts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.link_online_history_to_current_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_online_history_to_current_user() TO authenticated;
