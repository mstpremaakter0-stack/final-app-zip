
-- Check-in rewards configuration (singleton)
CREATE TABLE IF NOT EXISTS public.checkin_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT true,
  days_count INT NOT NULL DEFAULT 7 CHECK (days_count BETWEEN 1 AND 30),
  rewards INT[] NOT NULL DEFAULT ARRAY[10,18,18,18,18,18,30],
  cycle_after_complete BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.checkin_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.checkin_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "checkin_settings public read" ON public.checkin_settings;
CREATE POLICY "checkin_settings public read"
  ON public.checkin_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "checkin_settings super admin write" ON public.checkin_settings;
CREATE POLICY "checkin_settings super admin write"
  ON public.checkin_settings FOR UPDATE
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Replace check-in RPC to honor configured days_count + rewards
CREATE OR REPLACE FUNCTION public.perform_customer_checkin(p_device_id text)
RETURNS TABLE(reward integer, streak integer, balance integer, already_done boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  cfg public.checkin_settings;
  rewards INT[];
  days_n INT;
  row public.customer_checkins;
  today DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  yest DATE := today - 1;
  new_streak INT;
  reward_amt INT;
  idx INT;
BEGIN
  SELECT * INTO cfg FROM public.checkin_settings WHERE id = 1;
  IF NOT FOUND OR cfg.rewards IS NULL OR array_length(cfg.rewards,1) IS NULL THEN
    rewards := ARRAY[10,18,18,18,18,18,30];
    days_n := 7;
  ELSE
    rewards := cfg.rewards;
    days_n := LEAST(cfg.days_count, array_length(rewards,1));
  END IF;

  SELECT * INTO row FROM public.customer_checkins WHERE device_id = p_device_id;
  IF NOT FOUND THEN
    new_streak := 1;
    reward_amt := rewards[1];
    INSERT INTO public.customer_checkins(device_id, last_date, streak, balance)
      VALUES (p_device_id, today, new_streak, reward_amt);
    RETURN QUERY SELECT reward_amt, new_streak, reward_amt, false;
    RETURN;
  END IF;

  IF row.last_date = today THEN
    RETURN QUERY SELECT 0, row.streak, row.balance, true;
    RETURN;
  END IF;

  IF row.last_date = yest THEN
    -- Continue streak; cycle back to 1 after completing days_n if enabled
    IF row.streak >= days_n THEN
      new_streak := CASE WHEN COALESCE(cfg.cycle_after_complete, true) THEN 1 ELSE days_n END;
    ELSE
      new_streak := row.streak + 1;
    END IF;
  ELSE
    new_streak := 1;
  END IF;

  idx := LEAST(GREATEST(new_streak,1), array_length(rewards,1));
  reward_amt := rewards[idx];

  UPDATE public.customer_checkins
    SET last_date = today, streak = new_streak, balance = balance + reward_amt, updated_at = now()
    WHERE device_id = p_device_id;

  RETURN QUERY SELECT reward_amt, new_streak, row.balance + reward_amt, false;
END;
$function$;
