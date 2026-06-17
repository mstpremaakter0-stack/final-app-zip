-- Enums
DO $$ BEGIN
  CREATE TYPE public.push_audience AS ENUM ('all', 'restaurant', 'category');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.push_schedule_type AS ENUM ('once', 'recurring');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.push_campaign_status AS ENUM ('draft','scheduled','sending','sent','cancelled','paused');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Campaigns
CREATE TABLE IF NOT EXISTS public.push_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  icon_url text,
  target_url text,
  audience public.push_audience NOT NULL DEFAULT 'all',
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category text,
  schedule_type public.push_schedule_type NOT NULL DEFAULT 'once',
  scheduled_at timestamptz,
  cron_expr text,
  status public.push_campaign_status NOT NULL DEFAULT 'draft',
  last_run_at timestamptz,
  next_run_at timestamptz,
  sent_count integer NOT NULL DEFAULT 0,
  fail_count integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_campaigns_status_next ON public.push_campaigns(status, next_run_at);

ALTER TABLE public.push_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage push campaigns" ON public.push_campaigns;
CREATE POLICY "Admins manage push campaigns" ON public.push_campaigns
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Run log
CREATE TABLE IF NOT EXISTS public.push_campaign_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES public.push_campaigns(id) ON DELETE CASCADE,
  ran_at timestamptz NOT NULL DEFAULT now(),
  sent_count integer NOT NULL DEFAULT 0,
  fail_count integer NOT NULL DEFAULT 0,
  notes text
);
CREATE INDEX IF NOT EXISTS idx_push_runs_campaign ON public.push_campaign_runs(campaign_id, ran_at DESC);

ALTER TABLE public.push_campaign_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins view push runs" ON public.push_campaign_runs;
CREATE POLICY "Admins view push runs" ON public.push_campaign_runs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- updated_at trigger
DROP TRIGGER IF EXISTS trg_push_campaigns_updated ON public.push_campaigns;
CREATE TRIGGER trg_push_campaigns_updated
  BEFORE UPDATE ON public.push_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- Auto-push when a new loyalty_offer is inserted (active + due)
-- Uses pg_net to call the send-push-notification edge function.
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_on_new_offer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text;
  v_anon text;
  v_restaurant_name text;
  v_payload jsonb;
BEGIN
  IF NEW.is_active IS DISTINCT FROM true THEN RETURN NEW; END IF;
  IF NEW.start_at IS NOT NULL AND NEW.start_at > now() THEN RETURN NEW; END IF;

  BEGIN
    SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
    SELECT decrypted_secret INTO v_anon FROM vault.decrypted_secrets WHERE name = 'anon_key' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_url := NULL; v_anon := NULL;
  END;

  IF v_url IS NULL OR v_anon IS NULL THEN
    -- Project URL / anon key not stored in vault; skip silently (admin will configure).
    RETURN NEW;
  END IF;

  SELECT name INTO v_restaurant_name FROM public.restaurants WHERE id = NEW.restaurant_id;

  v_payload := jsonb_build_object(
    'restaurant_id', NEW.restaurant_id,
    'title', '🎉 নতুন অফার: ' || COALESCE(NEW.title, ''),
    'body', COALESCE(NEW.discount_percent::text, '') || '% OFF · ' || COALESCE(NEW.description, COALESCE(v_restaurant_name,'')),
    'url', '/online'
  );

  PERFORM net.http_post(
    url := v_url || '/functions/v1/send-push-notification',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || v_anon
    ),
    body := v_payload
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_offer_push ON public.loyalty_offers;
CREATE TRIGGER trg_loyalty_offer_push
  AFTER INSERT ON public.loyalty_offers
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_offer();

-- Make sure pg_net is enabled (idempotent)
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;