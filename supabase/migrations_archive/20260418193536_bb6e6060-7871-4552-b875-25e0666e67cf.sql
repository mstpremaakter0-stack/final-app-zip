-- ==== WhatsApp Marketing ====

CREATE TABLE public.whatsapp_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0,
  total_purchased integer NOT NULL DEFAULT 0,
  total_sent integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own wa credits" ON public.whatsapp_credits FOR SELECT
  USING (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view all wa credits" ON public.whatsapp_credits FOR SELECT
  USING (is_super_admin());
CREATE POLICY "Super admin insert wa credits" ON public.whatsapp_credits FOR INSERT
  WITH CHECK (is_super_admin());
CREATE POLICY "Super admin update wa credits" ON public.whatsapp_credits FOR UPDATE
  USING (is_super_admin());

CREATE TYPE public.wa_audience AS ENUM ('all_customers', 'loyalty_members', 'inactive_customers', 'membership_holders', 'custom');
CREATE TYPE public.wa_campaign_status AS ENUM ('draft', 'sending', 'completed', 'cancelled');

CREATE TABLE public.whatsapp_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  message_template text NOT NULL,
  audience wa_audience NOT NULL DEFAULT 'all_customers',
  audience_filter jsonb,
  recipients_count integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  status wa_campaign_status NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX idx_wa_campaigns_restaurant ON public.whatsapp_campaigns(restaurant_id, created_at DESC);

ALTER TABLE public.whatsapp_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage wa campaigns" ON public.whatsapp_campaigns FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view all wa campaigns" ON public.whatsapp_campaigns FOR SELECT
  USING (is_super_admin());

CREATE TABLE public.whatsapp_campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.whatsapp_campaigns(id) ON DELETE CASCADE,
  customer_name text,
  customer_phone text NOT NULL,
  personalized_message text NOT NULL,
  sent boolean NOT NULL DEFAULT false,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_wa_recipients_campaign ON public.whatsapp_campaign_recipients(campaign_id);

ALTER TABLE public.whatsapp_campaign_recipients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage wa recipients" ON public.whatsapp_campaign_recipients FOR ALL
  USING (EXISTS (SELECT 1 FROM whatsapp_campaigns c WHERE c.id = campaign_id AND owns_restaurant(c.restaurant_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM whatsapp_campaigns c WHERE c.id = campaign_id AND owns_restaurant(c.restaurant_id)));

-- Function: ensure credits row exists (call on demand)
CREATE OR REPLACE FUNCTION public.ensure_wa_credits(_restaurant_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _id uuid;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) AND NOT is_super_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  INSERT INTO whatsapp_credits (restaurant_id) VALUES (_restaurant_id)
  ON CONFLICT (restaurant_id) DO UPDATE SET updated_at = now()
  RETURNING id INTO _id;
  RETURN _id;
END $$;

-- Function: super admin grants WhatsApp credits to a restaurant
CREATE OR REPLACE FUNCTION public.grant_wa_credits(_restaurant_id uuid, _amount integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _new_balance integer;
BEGIN
  IF NOT is_super_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _amount <= 0 THEN
    RAISE EXCEPTION 'invalid_amount';
  END IF;
  PERFORM ensure_wa_credits(_restaurant_id);
  UPDATE whatsapp_credits
  SET balance = balance + _amount,
      total_purchased = total_purchased + _amount,
      updated_at = now()
  WHERE restaurant_id = _restaurant_id
  RETURNING balance INTO _new_balance;
  RETURN jsonb_build_object('balance', _new_balance, 'added', _amount);
END $$;

-- Function: build campaign recipient list and deduct credits, mark sending
CREATE OR REPLACE FUNCTION public.start_wa_campaign(_campaign_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _camp whatsapp_campaigns%ROWTYPE;
  _balance integer;
  _count integer;
  _restaurant_name text;
BEGIN
  SELECT * INTO _camp FROM whatsapp_campaigns WHERE id = _campaign_id;
  IF _camp IS NULL THEN RAISE EXCEPTION 'campaign_not_found'; END IF;
  IF NOT owns_restaurant(_camp.restaurant_id) THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF _camp.status <> 'draft' THEN RAISE EXCEPTION 'already_started'; END IF;

  SELECT name INTO _restaurant_name FROM restaurants WHERE id = _camp.restaurant_id;
  PERFORM ensure_wa_credits(_camp.restaurant_id);
  SELECT balance INTO _balance FROM whatsapp_credits WHERE restaurant_id = _camp.restaurant_id;

  -- Build recipients based on audience
  IF _camp.audience = 'all_customers' THEN
    INSERT INTO whatsapp_campaign_recipients (campaign_id, customer_name, customer_phone, personalized_message)
    SELECT _campaign_id, COALESCE(name, 'অতিথি'), phone,
           replace(replace(_camp.message_template, '{name}', COALESCE(name, 'অতিথি')), '{restaurant}', _restaurant_name)
    FROM customer_profiles WHERE restaurant_id = _camp.restaurant_id AND phone IS NOT NULL;
  ELSIF _camp.audience = 'loyalty_members' THEN
    INSERT INTO whatsapp_campaign_recipients (campaign_id, customer_name, customer_phone, personalized_message)
    SELECT DISTINCT ON (cp.phone) _campaign_id, COALESCE(cp.name, 'অতিথি'), cp.phone,
           replace(replace(_camp.message_template, '{name}', COALESCE(cp.name, 'অতিথি')), '{restaurant}', _restaurant_name)
    FROM customer_profiles cp
    INNER JOIN customer_wallets cw ON cw.phone = cp.phone
    WHERE cp.restaurant_id = _camp.restaurant_id AND cp.phone IS NOT NULL;
  ELSIF _camp.audience = 'inactive_customers' THEN
    INSERT INTO whatsapp_campaign_recipients (campaign_id, customer_name, customer_phone, personalized_message)
    SELECT _campaign_id, COALESCE(name, 'অতিথি'), phone,
           replace(replace(_camp.message_template, '{name}', COALESCE(name, 'অতিথি')), '{restaurant}', _restaurant_name)
    FROM customer_profiles
    WHERE restaurant_id = _camp.restaurant_id AND phone IS NOT NULL
      AND last_seen_at < (now() - interval '15 days');
  ELSIF _camp.audience = 'membership_holders' THEN
    INSERT INTO whatsapp_campaign_recipients (campaign_id, customer_name, customer_phone, personalized_message)
    SELECT DISTINCT ON (cp.phone) _campaign_id, COALESCE(cp.name, 'অতিথি'), cp.phone,
           replace(replace(_camp.message_template, '{name}', COALESCE(cp.name, 'অতিথি')), '{restaurant}', _restaurant_name)
    FROM customer_profiles cp
    INNER JOIN customer_memberships cm ON cm.customer_phone = cp.phone AND cm.restaurant_id = cp.restaurant_id
    WHERE cp.restaurant_id = _camp.restaurant_id AND cp.phone IS NOT NULL AND cm.is_active = true;
  END IF;

  SELECT count(*) INTO _count FROM whatsapp_campaign_recipients WHERE campaign_id = _campaign_id;

  IF _count = 0 THEN
    UPDATE whatsapp_campaigns SET status = 'cancelled', updated_at = now() WHERE id = _campaign_id;
    RETURN jsonb_build_object('error', 'no_recipients');
  END IF;

  IF _balance < _count THEN
    DELETE FROM whatsapp_campaign_recipients WHERE campaign_id = _campaign_id;
    RETURN jsonb_build_object('error', 'insufficient_credits', 'needed', _count, 'have', _balance);
  END IF;

  -- Deduct credits
  UPDATE whatsapp_credits
  SET balance = balance - _count, total_sent = total_sent + _count, updated_at = now()
  WHERE restaurant_id = _camp.restaurant_id;

  UPDATE whatsapp_campaigns
  SET status = 'sending', recipients_count = _count, updated_at = now()
  WHERE id = _campaign_id;

  RETURN jsonb_build_object('recipients', _count, 'remaining_balance', _balance - _count);
END $$;

-- Function: mark a recipient as sent (incremental)
CREATE OR REPLACE FUNCTION public.mark_wa_recipient_sent(_recipient_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _camp_id uuid;
  _restaurant_id uuid;
  _total integer;
  _sent integer;
BEGIN
  SELECT campaign_id INTO _camp_id FROM whatsapp_campaign_recipients WHERE id = _recipient_id;
  IF _camp_id IS NULL THEN RAISE EXCEPTION 'recipient_not_found'; END IF;
  SELECT restaurant_id INTO _restaurant_id FROM whatsapp_campaigns WHERE id = _camp_id;
  IF NOT owns_restaurant(_restaurant_id) THEN RAISE EXCEPTION 'forbidden'; END IF;

  UPDATE whatsapp_campaign_recipients SET sent = true, sent_at = now() WHERE id = _recipient_id AND sent = false;

  SELECT recipients_count, count(*) FILTER (WHERE r.sent)
  INTO _total, _sent
  FROM whatsapp_campaigns c
  LEFT JOIN whatsapp_campaign_recipients r ON r.campaign_id = c.id
  WHERE c.id = _camp_id
  GROUP BY c.recipients_count;

  UPDATE whatsapp_campaigns SET sent_count = _sent, updated_at = now(),
    status = CASE WHEN _sent >= _total THEN 'completed'::wa_campaign_status ELSE 'sending'::wa_campaign_status END,
    completed_at = CASE WHEN _sent >= _total THEN now() ELSE NULL END
  WHERE id = _camp_id;

  RETURN jsonb_build_object('sent', _sent, 'total', _total);
END $$;


-- ==== Table Reservations ====

CREATE TYPE public.reservation_status AS ENUM ('pending', 'confirmed', 'seated', 'no_show', 'cancelled');

CREATE TABLE public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  table_id uuid REFERENCES public.restaurant_tables(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  party_size integer NOT NULL DEFAULT 2,
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 90,
  status reservation_status NOT NULL DEFAULT 'pending',
  notes text,
  advance_amount numeric NOT NULL DEFAULT 0,
  advance_paid boolean NOT NULL DEFAULT false,
  payment_method text,
  payment_trx_id text,
  payment_sender_number text,
  device_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  seated_at timestamptz,
  cancelled_at timestamptz
);

CREATE INDEX idx_reservations_restaurant_time ON public.reservations(restaurant_id, scheduled_at);
CREATE INDEX idx_reservations_status ON public.reservations(restaurant_id, status);

ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone create reservation" ON public.reservations FOR INSERT
  WITH CHECK (party_size > 0 AND length(customer_name) >= 2 AND length(customer_phone) >= 8);
CREATE POLICY "Owner manage reservations" ON public.reservations FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view reservations" ON public.reservations FOR SELECT
  USING (is_super_admin());

-- Add reservation_enabled + advance_amount settings to restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS reservation_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reservation_advance_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reservation_min_lead_hours integer NOT NULL DEFAULT 2;

-- Trigger: keep updated_at fresh
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_reservations_touch BEFORE UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_wa_credits_touch BEFORE UPDATE ON public.whatsapp_credits
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TRIGGER trg_wa_campaigns_touch BEFORE UPDATE ON public.whatsapp_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Validation trigger: scheduled_at must be in future at insert
CREATE OR REPLACE FUNCTION public.validate_reservation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.scheduled_at <= now() THEN
    RAISE EXCEPTION 'scheduled_at must be in the future';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_reservations_validate BEFORE INSERT ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.validate_reservation();