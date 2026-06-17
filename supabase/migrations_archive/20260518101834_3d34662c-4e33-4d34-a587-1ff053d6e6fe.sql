
ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS cancelled_by text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS refund_status text NOT NULL DEFAULT 'not_required';

CREATE OR REPLACE FUNCTION public.customer_cancel_online_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.online_orders%ROWTYPE;
  v_refund text := 'not_required';
BEGIN
  SELECT * INTO v_order FROM public.online_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'অর্ডার পাওয়া যায়নি';
  END IF;

  IF v_order.status = 'cancelled' THEN
    RAISE EXCEPTION 'অর্ডার আগেই বাতিল হয়েছে';
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'দুঃখিত! রেস্টুরেন্ট অর্ডার কনফার্ম করে ফেলেছে — এখন আর বাতিল করা যাবে না। সাহায্যের জন্য রেস্টুরেন্টে কল করুন।';
  END IF;

  IF v_order.payment_method IN ('bkash','nagad') THEN
    v_refund := 'pending';
  END IF;

  UPDATE public.online_orders
     SET status = 'cancelled',
         cancelled_by = 'customer',
         cancelled_at = now(),
         refund_status = v_refund,
         updated_at = now()
   WHERE id = p_order_id;

  RETURN jsonb_build_object('ok', true, 'refund_status', v_refund);
END;
$$;

GRANT EXECUTE ON FUNCTION public.customer_cancel_online_order(uuid) TO anon, authenticated;
