-- ========== 1. SERVICE KILL SWITCHES (global) ==========
CREATE TABLE IF NOT EXISTS public.service_kill_switches (
  key text PRIMARY KEY,
  label text NOT NULL,
  category text NOT NULL,
  description text,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.service_kill_switches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone read kill switches"
  ON public.service_kill_switches FOR SELECT
  USING (true);

CREATE POLICY "Super admin manage kill switches"
  ON public.service_kill_switches FOR ALL
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- ========== 2. PER-RESTAURANT OVERRIDES ==========
CREATE TABLE IF NOT EXISTS public.restaurant_service_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  service_key text NOT NULL REFERENCES public.service_kill_switches(key) ON DELETE CASCADE,
  enabled boolean NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  UNIQUE(restaurant_id, service_key)
);

ALTER TABLE public.restaurant_service_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read overrides"
  ON public.restaurant_service_overrides FOR SELECT
  USING (true);

CREATE POLICY "Super admin manage overrides"
  ON public.restaurant_service_overrides FOR ALL
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- ========== 3. HELPER FUNCTIONS ==========
-- Resolve effective state: override > global default
CREATE OR REPLACE FUNCTION public.is_service_enabled(_key text, _restaurant_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT enabled FROM public.restaurant_service_overrides
     WHERE service_key = _key AND restaurant_id = _restaurant_id LIMIT 1),
    (SELECT enabled FROM public.service_kill_switches WHERE key = _key LIMIT 1),
    true
  );
$$;

-- ========== 4. AUDIT LOG TRIGGERS ==========
CREATE OR REPLACE FUNCTION public.log_service_switch_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF OLD.enabled IS DISTINCT FROM NEW.enabled THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (
      COALESCE(NEW.updated_by, auth.uid()),
      CASE WHEN NEW.enabled THEN 'service_enable' ELSE 'service_disable' END,
      'service', NULL,
      jsonb_build_object('key', NEW.key, 'previous', OLD.enabled, 'new', NEW.enabled)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_service_switch ON public.service_kill_switches;
CREATE TRIGGER trg_log_service_switch
  AFTER UPDATE ON public.service_kill_switches
  FOR EACH ROW EXECUTE FUNCTION public.log_service_switch_change();

CREATE OR REPLACE FUNCTION public.log_service_override_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (COALESCE(NEW.updated_by, auth.uid()), 'service_override_set', 'restaurant', NEW.restaurant_id,
      jsonb_build_object('key', NEW.service_key, 'enabled', NEW.enabled, 'reason', NEW.reason));
  ELSIF TG_OP = 'UPDATE' AND OLD.enabled IS DISTINCT FROM NEW.enabled THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (COALESCE(NEW.updated_by, auth.uid()), 'service_override_change', 'restaurant', NEW.restaurant_id,
      jsonb_build_object('key', NEW.service_key, 'previous', OLD.enabled, 'new', NEW.enabled));
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), 'service_override_remove', 'restaurant', OLD.restaurant_id,
      jsonb_build_object('key', OLD.service_key));
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_log_service_override ON public.restaurant_service_overrides;
CREATE TRIGGER trg_log_service_override
  AFTER INSERT OR UPDATE OR DELETE ON public.restaurant_service_overrides
  FOR EACH ROW EXECUTE FUNCTION public.log_service_override_change();

-- ========== 5. SEED 12 KNOWN SERVICES ==========
INSERT INTO public.service_kill_switches (key, label, category, description, enabled) VALUES
  ('ai_churn_predict',       'AI Churn Prediction',     'ai', 'Predicts which customers will stop ordering', true),
  ('ai_personalized_offer',  'AI Personalized Offers',  'ai', 'Generates per-customer discount banners',     true),
  ('ai_stock_insights',      'AI Stock Insights',       'ai', 'Predicts inventory needs from order data',    true),
  ('ai_review_sentiment',    'AI Review Sentiment',     'ai', 'Analyzes customer review tone',               true),
  ('realtime_orders',        'Realtime Updates',        'api', 'Live order/kitchen sync via websocket',      true),
  ('cron_birthday',          'Birthday Greetings Cron', 'api', 'Daily cron sending birthday rewards',        true),
  ('cron_daily_reports',     'Daily Cash Close Cron',   'api', 'Auto-generates daily finance report',        true),
  ('weather_api',            'Weather Suggestions',     'api', 'Open-Meteo weather-based menu hints',        true),
  ('tracking_pixels',        'Tracking Pixels',         'api', 'Facebook/Google/GTM analytics scripts',      true),
  ('location_ping',          'Customer Location Ping',  'api', 'Browser geolocation for hot-zone map',       true),
  ('spin_wheel',             'Spin Wheel Game',         'engagement', 'Customer spin-to-win prizes',         true),
  ('whatsapp_marketing',     'WhatsApp Marketing',      'engagement', 'Bulk WhatsApp message sender',        true),
  ('pwa_install',            'PWA Install Banner',      'pwa', 'Service worker + add-to-home-screen prompt', true)
ON CONFLICT (key) DO NOTHING;

-- ========== 6. INDEXES ==========
CREATE INDEX IF NOT EXISTS idx_service_overrides_restaurant ON public.restaurant_service_overrides(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_service_overrides_key ON public.restaurant_service_overrides(service_key);