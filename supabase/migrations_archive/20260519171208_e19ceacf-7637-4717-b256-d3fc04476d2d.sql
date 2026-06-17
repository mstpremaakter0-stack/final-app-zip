-- ============================================================
-- E2.1 — Customer push on order status change
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_customer_on_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_anon text;
  v_user_id uuid;
  v_title text;
  v_body text;
  v_status_label text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF NEW.entry_user_id IS NULL THEN RETURN NEW; END IF;

  SELECT user_id INTO v_user_id FROM public.entry_users WHERE id = NEW.entry_user_id;
  IF v_user_id IS NULL THEN RETURN NEW; END IF;

  v_status_label := CASE NEW.status::text
    WHEN 'accepted' THEN '✅ অর্ডার গ্রহণ করা হয়েছে'
    WHEN 'preparing' THEN '👨‍🍳 খাবার তৈরি হচ্ছে'
    WHEN 'ready' THEN '📦 খাবার প্রস্তুত'
    WHEN 'rider_assigned' THEN '🛵 রাইডার assigned হয়েছে'
    WHEN 'picked_up' THEN '🛵 রাইডার আসছেন'
    WHEN 'out_for_delivery' THEN '🛵 ডেলিভারির পথে'
    WHEN 'delivered' THEN '🎉 ডেলিভারি সম্পন্ন'
    WHEN 'cancelled' THEN '❌ অর্ডার বাতিল হয়েছে'
    ELSE NULL
  END;

  IF v_status_label IS NULL THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
    SELECT decrypted_secret INTO v_anon FROM vault.decrypted_secrets WHERE name = 'anon_key' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_url := NULL; v_anon := NULL;
  END;
  IF v_url IS NULL OR v_anon IS NULL THEN RETURN NEW; END IF;

  v_title := v_status_label;
  v_body := 'অর্ডার #' || COALESCE(NEW.code, '') || ' — ৳' || COALESCE(NEW.total::text, '');

  PERFORM net.http_post(
    url := v_url || '/functions/v1/send-push-notification',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || v_anon),
    body := jsonb_build_object(
      'user_ids', jsonb_build_array(v_user_id),
      'title', v_title,
      'body', v_body,
      'url', '/online/track/' || COALESCE(NEW.code, '')
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_online_order_customer_push ON public.online_orders;
CREATE TRIGGER trg_online_order_customer_push
  AFTER UPDATE OF status ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_customer_on_status_change();

-- ============================================================
-- E2.2 — Push rider when assigned
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_rider_on_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_anon text;
  v_user_id uuid;
BEGIN
  IF NEW.rider_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.rider_id IS NOT DISTINCT FROM OLD.rider_id THEN RETURN NEW; END IF;

  SELECT user_id INTO v_user_id FROM public.riders WHERE id = NEW.rider_id;
  IF v_user_id IS NULL THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
    SELECT decrypted_secret INTO v_anon FROM vault.decrypted_secrets WHERE name = 'anon_key' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_url := NULL; v_anon := NULL;
  END;
  IF v_url IS NULL OR v_anon IS NULL THEN RETURN NEW; END IF;

  PERFORM net.http_post(
    url := v_url || '/functions/v1/send-push-notification',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || v_anon),
    body := jsonb_build_object(
      'user_ids', jsonb_build_array(v_user_id),
      'title', '🛵 নতুন ডেলিভারি assigned',
      'body', 'অর্ডার #' || COALESCE(NEW.code, '') || ' — ৳' || COALESCE(NEW.total::text, ''),
      'url', '/rider/order/' || NEW.id::text
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_online_order_rider_push ON public.online_orders;
CREATE TRIGGER trg_online_order_rider_push
  AFTER INSERT OR UPDATE OF rider_id ON public.online_orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_rider_on_assignment();

-- ============================================================
-- E2.3 — Inactive rider reminder
-- ============================================================
-- Track when reminder was last sent (avoid spam)
ALTER TABLE public.riders ADD COLUMN IF NOT EXISTS last_inactive_reminder_at timestamptz;

CREATE OR REPLACE FUNCTION public.send_rider_inactive_reminders()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_anon text;
  v_rider record;
  v_count int := 0;
BEGIN
  BEGIN
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
    SELECT decrypted_secret INTO v_anon FROM vault.decrypted_secrets WHERE name = 'anon_key' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('error','no_vault');
  END;
  IF v_url IS NULL OR v_anon IS NULL THEN RETURN jsonb_build_object('error','no_vault'); END IF;

  FOR v_rider IN
    SELECT id, user_id
    FROM public.riders
    WHERE is_active IS TRUE
      AND is_online IS FALSE
      AND verification_status = 'approved'
      AND last_ping_at IS NOT NULL
      AND last_ping_at < now() - interval '2 hours'
      AND last_ping_at > now() - interval '7 days'
      AND (last_inactive_reminder_at IS NULL OR last_inactive_reminder_at < now() - interval '12 hours')
  LOOP
    PERFORM net.http_post(
      url := v_url || '/functions/v1/send-push-notification',
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || v_anon),
      body := jsonb_build_object(
        'user_ids', jsonb_build_array(v_rider.user_id),
        'title', '🛵 অনলাইন হন',
        'body', 'আপনি অনেকক্ষণ অফলাইন। অর্ডার মিস করছেন — এখনই online হন!',
        'url', '/rider/dashboard'
      )
    );
    UPDATE public.riders SET last_inactive_reminder_at = now() WHERE id = v_rider.id;
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('sent', v_count);
END;
$$;

-- Cron every 30 minutes
DO $$
BEGIN
  PERFORM cron.unschedule('rider-inactive-reminder');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

SELECT cron.schedule(
  'rider-inactive-reminder',
  '*/30 * * * *',
  $$ SELECT public.send_rider_inactive_reminders(); $$
);