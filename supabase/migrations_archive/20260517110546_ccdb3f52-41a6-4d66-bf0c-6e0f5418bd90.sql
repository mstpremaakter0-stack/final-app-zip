
CREATE TABLE IF NOT EXISTS public.customer_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL UNIQUE,
  last_date DATE,
  streak INT NOT NULL DEFAULT 0,
  balance INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_checkins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read checkins" ON public.customer_checkins FOR SELECT USING (true);
CREATE POLICY "Public insert checkins" ON public.customer_checkins FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update checkins" ON public.customer_checkins FOR UPDATE USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.perform_customer_checkin(p_device_id TEXT)
RETURNS TABLE(reward INT, streak INT, balance INT, already_done BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rewards INT[] := ARRAY[10, 18, 18, 18, 18, 18, 30];
  row public.customer_checkins;
  today DATE := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  yest DATE := today - 1;
  new_streak INT;
  reward_amt INT;
BEGIN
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
    new_streak := LEAST(row.streak + 1, 7);
  ELSE
    new_streak := 1;
  END IF;
  reward_amt := rewards[new_streak];

  UPDATE public.customer_checkins
    SET last_date = today, streak = new_streak, balance = balance + reward_amt, updated_at = now()
    WHERE device_id = p_device_id;

  RETURN QUERY SELECT reward_amt, new_streak, row.balance + reward_amt, false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.perform_customer_checkin(TEXT) TO anon, authenticated;
