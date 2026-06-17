-- 1. Update submit_spin_claim — auto verify small prizes
CREATE OR REPLACE FUNCTION public.submit_spin_claim(
  _result_id uuid, _phone text, _screenshot_url text, _post_url text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.spin_results;
  v_phone text;
  v_auto_verify boolean := false;
  v_new_status text;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  SELECT * INTO v_row FROM public.spin_results WHERE id = _result_id;
  IF v_row IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_found'); END IF;

  -- Phone match (skip for anon)
  IF v_row.customer_phone NOT LIKE 'anon%' AND v_row.customer_phone <> v_phone THEN
    RETURN jsonb_build_object('success', false, 'error', 'phone_mismatch');
  END IF;
  IF v_row.status NOT IN ('won','pending_verify') THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_claimable');
  END IF;

  -- Auto-verify small prizes
  IF v_row.prize_type = 'free_item'
     OR (v_row.prize_type = 'discount_percent' AND v_row.prize_value <= 10)
     OR (v_row.prize_type = 'discount_amount' AND v_row.prize_value <= 50)
  THEN
    v_auto_verify := true;
    v_new_status := 'verified';
  ELSE
    v_new_status := 'pending_verify';
  END IF;

  UPDATE public.spin_results
    SET social_screenshot_url = COALESCE(_screenshot_url, social_screenshot_url),
        social_post_url = COALESCE(_post_url, social_post_url),
        status = v_new_status,
        verified_at = CASE WHEN v_auto_verify THEN now() ELSE verified_at END,
        admin_note = CASE WHEN v_auto_verify THEN 'auto-verified (small prize)' ELSE admin_note END
    WHERE id = _result_id;

  RETURN jsonb_build_object('success', true, 'auto_verified', v_auto_verify);
END;
$function$;

-- 2. Public winners feed view — fully privacy-safe
CREATE OR REPLACE VIEW public.public_winners_feed
WITH (security_invoker=on) AS
SELECT
  sr.id,
  sr.prize_label,
  sr.prize_type,
  sr.created_at,
  r.name AS restaurant_name,
  r.slug AS restaurant_slug,
  o.table_number
FROM public.spin_results sr
JOIN public.restaurants r ON r.id = sr.restaurant_id
LEFT JOIN public.orders o ON o.id = sr.order_id
WHERE sr.status IN ('verified','redeemed')
  AND sr.created_at > now() - interval '7 days'
ORDER BY sr.created_at DESC
LIMIT 50;

GRANT SELECT ON public.public_winners_feed TO anon, authenticated;