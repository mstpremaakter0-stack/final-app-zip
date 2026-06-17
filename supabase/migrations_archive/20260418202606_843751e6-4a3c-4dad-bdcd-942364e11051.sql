
-- WhatsApp credit purchase requests (owner -> admin)
CREATE TABLE public.whatsapp_credit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  credits_amount integer NOT NULL CHECK (credits_amount > 0),
  bdt_amount numeric NOT NULL DEFAULT 0,
  bkash_number text,
  bkash_trx_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_wa_credit_req_restaurant ON public.whatsapp_credit_requests(restaurant_id, created_at DESC);
CREATE INDEX idx_wa_credit_req_status ON public.whatsapp_credit_requests(status, created_at DESC);

ALTER TABLE public.whatsapp_credit_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own wa credit requests"
ON public.whatsapp_credit_requests FOR SELECT
USING (owns_restaurant(restaurant_id));

CREATE POLICY "Owner create wa credit request"
ON public.whatsapp_credit_requests FOR INSERT
WITH CHECK (owns_restaurant(restaurant_id) AND status = 'pending');

CREATE POLICY "Super admin view all wa credit requests"
ON public.whatsapp_credit_requests FOR SELECT
USING (is_super_admin());

CREATE POLICY "Super admin update wa credit requests"
ON public.whatsapp_credit_requests FOR UPDATE
USING (is_super_admin());

-- RPC: owner submits a credit purchase request
CREATE OR REPLACE FUNCTION public.request_wa_credits(
  _restaurant_id uuid,
  _credits integer,
  _bdt numeric,
  _bkash_number text,
  _bkash_trx_id text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _id uuid;
BEGIN
  IF NOT owns_restaurant(_restaurant_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF _credits <= 0 THEN RAISE EXCEPTION 'invalid_credits'; END IF;
  IF coalesce(_bkash_trx_id,'') = '' THEN RAISE EXCEPTION 'missing_trx'; END IF;

  INSERT INTO whatsapp_credit_requests (restaurant_id, credits_amount, bdt_amount, bkash_number, bkash_trx_id)
  VALUES (_restaurant_id, _credits, coalesce(_bdt,0), _bkash_number, _bkash_trx_id)
  RETURNING id INTO _id;

  RETURN jsonb_build_object('success', true, 'id', _id);
END $$;

-- RPC: super admin approves or rejects a request (approval grants credits)
CREATE OR REPLACE FUNCTION public.approve_wa_credit_request(
  _request_id uuid,
  _approve boolean,
  _note text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _req whatsapp_credit_requests%ROWTYPE;
  _new_balance integer;
BEGIN
  IF NOT is_super_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;

  SELECT * INTO _req FROM whatsapp_credit_requests WHERE id = _request_id FOR UPDATE;
  IF _req.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF _req.status <> 'pending' THEN RAISE EXCEPTION 'already_decided'; END IF;

  IF _approve THEN
    PERFORM ensure_wa_credits(_req.restaurant_id);
    UPDATE whatsapp_credits
      SET balance = balance + _req.credits_amount,
          total_purchased = total_purchased + _req.credits_amount,
          updated_at = now()
      WHERE restaurant_id = _req.restaurant_id
      RETURNING balance INTO _new_balance;

    UPDATE whatsapp_credit_requests
      SET status='approved', reviewed_by=auth.uid(), reviewed_at=now(), admin_note=_note
      WHERE id=_request_id;

    RETURN jsonb_build_object('success', true, 'approved', true, 'new_balance', _new_balance);
  ELSE
    UPDATE whatsapp_credit_requests
      SET status='rejected', reviewed_by=auth.uid(), reviewed_at=now(), admin_note=_note
      WHERE id=_request_id;
    RETURN jsonb_build_object('success', true, 'approved', false);
  END IF;
END $$;
