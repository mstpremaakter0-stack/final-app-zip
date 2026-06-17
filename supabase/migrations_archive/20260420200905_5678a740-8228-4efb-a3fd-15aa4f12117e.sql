-- WhatsApp Marketing v2: Admin-mediated sending flow
-- Owner submits request → Admin sees pending → Admin sets rate & completes → credits deducted

-- 1. Add admin-flow columns to whatsapp_campaigns
ALTER TABLE public.whatsapp_campaigns
  ADD COLUMN IF NOT EXISTS requested_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS estimated_cost integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS actual_sent_count integer,
  ADD COLUMN IF NOT EXISTS actual_cost integer,
  ADD COLUMN IF NOT EXISTS per_message_rate numeric NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS admin_note text,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS admin_user_id uuid;

-- 2. Update status enum semantics: draft → pending_admin → in_progress → completed/cancelled
-- (keep existing 'sending' for backward compat, treat as 'in_progress')

-- 3. Drop old start_wa_campaign RPC (owner no longer triggers send directly)
DROP FUNCTION IF EXISTS public.start_wa_campaign(uuid);

-- 4. New RPC: owner submits campaign for admin processing (holds credits)
CREATE OR REPLACE FUNCTION public.submit_wa_campaign_for_admin(
  _campaign_id uuid,
  _requested_count integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _campaign whatsapp_campaigns%ROWTYPE;
  _balance integer;
  _rate numeric;
  _estimated integer;
  _recipient record;
  _personalized text;
  _restaurant_name text;
  _inserted_count integer := 0;
BEGIN
  SELECT * INTO _campaign FROM whatsapp_campaigns WHERE id = _campaign_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'campaign_not_found');
  END IF;

  IF NOT owns_restaurant(_campaign.restaurant_id) THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF _campaign.status NOT IN ('draft') THEN
    RETURN jsonb_build_object('error', 'already_submitted');
  END IF;

  IF _requested_count < 1 THEN
    RETURN jsonb_build_object('error', 'invalid_count');
  END IF;

  -- Get current per-message rate (admin-controlled global)
  SELECT COALESCE((value)::numeric, 1) INTO _rate
  FROM platform_settings_kv
  WHERE key = 'wa_per_message_rate'
  LIMIT 1;
  _rate := COALESCE(_rate, 1);

  _estimated := CEIL(_requested_count * _rate)::integer;

  -- Check & hold credits
  SELECT balance INTO _balance FROM whatsapp_credits WHERE restaurant_id = _campaign.restaurant_id;
  IF COALESCE(_balance, 0) < _estimated THEN
    RETURN jsonb_build_object('error', 'insufficient_credits', 'needed', _estimated, 'have', COALESCE(_balance, 0));
  END IF;

  -- Build recipient list (cap at requested_count)
  SELECT name INTO _restaurant_name FROM restaurants WHERE id = _campaign.restaurant_id;

  FOR _recipient IN
    SELECT DISTINCT ON (phone) phone, name
    FROM (
      SELECT customer_phone AS phone, customer_name AS name, created_at
      FROM orders
      WHERE restaurant_id = _campaign.restaurant_id
        AND customer_phone IS NOT NULL AND length(customer_phone) >= 10
        AND CASE
          WHEN _campaign.audience = 'inactive_customers' THEN created_at < now() - interval '15 days'
          WHEN _campaign.audience = 'loyalty_members' THEN loyalty_phone IS NOT NULL
          ELSE true
        END
      UNION ALL
      SELECT customer_phone AS phone, NULL AS name, issued_at AS created_at
      FROM customer_memberships
      WHERE restaurant_id = _campaign.restaurant_id
        AND _campaign.audience = 'membership_holders'
        AND is_active = true
    ) t
    ORDER BY phone, created_at DESC
    LIMIT _requested_count
  LOOP
    _personalized := replace(replace(_campaign.message_template,
      '{name}', COALESCE(_recipient.name, 'Customer')),
      '{restaurant}', COALESCE(_restaurant_name, ''));

    INSERT INTO whatsapp_campaign_recipients (campaign_id, customer_name, customer_phone, personalized_message)
    VALUES (_campaign_id, _recipient.name, _recipient.phone, _personalized);
    _inserted_count := _inserted_count + 1;
  END LOOP;

  IF _inserted_count = 0 THEN
    RETURN jsonb_build_object('error', 'no_recipients');
  END IF;

  -- Recompute estimate based on actual found recipients
  _estimated := CEIL(_inserted_count * _rate)::integer;

  -- Hold credits (deduct now, admin can refund unused on complete)
  UPDATE whatsapp_credits
  SET balance = balance - _estimated, updated_at = now()
  WHERE restaurant_id = _campaign.restaurant_id;

  -- Update campaign
  UPDATE whatsapp_campaigns
  SET status = 'sending',
      requested_count = _inserted_count,
      recipients_count = _inserted_count,
      estimated_cost = _estimated,
      per_message_rate = _rate,
      submitted_at = now()
  WHERE id = _campaign_id;

  RETURN jsonb_build_object('success', true, 'recipients', _inserted_count, 'estimated_cost', _estimated, 'rate', _rate);
END;
$$;

-- 5. Admin RPC: complete campaign with actual sent count
CREATE OR REPLACE FUNCTION public.admin_complete_wa_campaign(
  _campaign_id uuid,
  _actual_sent integer,
  _final_rate numeric DEFAULT NULL,
  _admin_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _campaign whatsapp_campaigns%ROWTYPE;
  _final_cost integer;
  _refund integer;
  _rate numeric;
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('error', 'not_admin');
  END IF;

  SELECT * INTO _campaign FROM whatsapp_campaigns WHERE id = _campaign_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF _campaign.status NOT IN ('sending') THEN
    RETURN jsonb_build_object('error', 'not_in_progress');
  END IF;

  IF _actual_sent < 0 OR _actual_sent > _campaign.recipients_count THEN
    RETURN jsonb_build_object('error', 'invalid_sent_count');
  END IF;

  _rate := COALESCE(_final_rate, _campaign.per_message_rate, 1);
  _final_cost := CEIL(_actual_sent * _rate)::integer;
  _refund := _campaign.estimated_cost - _final_cost;

  -- Refund unused credits (or charge extra if final > estimated)
  IF _refund <> 0 THEN
    UPDATE whatsapp_credits
    SET balance = balance + _refund,
        total_sent = total_sent + _final_cost,
        updated_at = now()
    WHERE restaurant_id = _campaign.restaurant_id;
  ELSE
    UPDATE whatsapp_credits
    SET total_sent = total_sent + _final_cost, updated_at = now()
    WHERE restaurant_id = _campaign.restaurant_id;
  END IF;

  -- Mark campaign complete
  UPDATE whatsapp_campaigns
  SET status = 'completed',
      sent_count = _actual_sent,
      actual_sent_count = _actual_sent,
      actual_cost = _final_cost,
      per_message_rate = _rate,
      admin_note = _admin_note,
      admin_user_id = auth.uid(),
      completed_at = now()
  WHERE id = _campaign_id;

  -- Mark all recipients as sent up to actual count
  WITH limited AS (
    SELECT id FROM whatsapp_campaign_recipients
    WHERE campaign_id = _campaign_id
    ORDER BY created_at ASC
    LIMIT _actual_sent
  )
  UPDATE whatsapp_campaign_recipients SET sent = true, sent_at = now()
  WHERE id IN (SELECT id FROM limited);

  RETURN jsonb_build_object('success', true, 'final_cost', _final_cost, 'refunded', GREATEST(0, _refund));
END;
$$;

-- 6. Admin RPC: cancel campaign and refund all held credits
CREATE OR REPLACE FUNCTION public.admin_cancel_wa_campaign(
  _campaign_id uuid,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _campaign whatsapp_campaigns%ROWTYPE;
BEGIN
  IF NOT is_super_admin() THEN
    RETURN jsonb_build_object('error', 'not_admin');
  END IF;

  SELECT * INTO _campaign FROM whatsapp_campaigns WHERE id = _campaign_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'not_found');
  END IF;

  IF _campaign.status NOT IN ('sending', 'draft') THEN
    RETURN jsonb_build_object('error', 'not_cancellable');
  END IF;

  -- Refund estimated cost
  IF _campaign.estimated_cost > 0 THEN
    UPDATE whatsapp_credits
    SET balance = balance + _campaign.estimated_cost, updated_at = now()
    WHERE restaurant_id = _campaign.restaurant_id;
  END IF;

  UPDATE whatsapp_campaigns
  SET status = 'cancelled',
      admin_note = _reason,
      admin_user_id = auth.uid(),
      completed_at = now()
  WHERE id = _campaign_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 7. platform_settings_kv table for admin-controlled rate (if not exists)
CREATE TABLE IF NOT EXISTS public.platform_settings_kv (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.platform_settings_kv ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read kv" ON public.platform_settings_kv;
CREATE POLICY "Public read kv" ON public.platform_settings_kv FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin write kv" ON public.platform_settings_kv;
CREATE POLICY "Admin write kv" ON public.platform_settings_kv FOR ALL
  USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Seed default rate
INSERT INTO public.platform_settings_kv (key, value)
VALUES ('wa_per_message_rate', '1')
ON CONFLICT (key) DO NOTHING;

-- 8. Allow admins to view all campaigns + recipients for processing
DROP POLICY IF EXISTS "Super admin view all wa campaigns" ON public.whatsapp_campaigns;
CREATE POLICY "Super admin view all wa campaigns" ON public.whatsapp_campaigns
  FOR SELECT USING (is_super_admin());

DROP POLICY IF EXISTS "Super admin view all wa recipients" ON public.whatsapp_campaign_recipients;
CREATE POLICY "Super admin view all wa recipients" ON public.whatsapp_campaign_recipients
  FOR SELECT USING (is_super_admin());