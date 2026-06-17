
-- 1. Add DOB & anniversary to customer_wallets (optional)
ALTER TABLE public.customer_wallets
  ADD COLUMN IF NOT EXISTS dob date,
  ADD COLUMN IF NOT EXISTS anniversary date;

-- 2. Add birthday automation settings to restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS birthday_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS birthday_reward_text text DEFAULT '১টি ফ্রি ডেজার্ট 🎂',
  ADD COLUMN IF NOT EXISTS anniversary_reward_text text DEFAULT 'বিশেষ ২০% ছাড় 💝',
  ADD COLUMN IF NOT EXISTS birthday_message_template text DEFAULT 'শুভ জন্মদিন, {name}! 🎉 আজ {restaurant} এ আসুন — আপনার জন্য রয়েছে {reward}। ভালোবাসায়, {restaurant} টিম ❤️',
  ADD COLUMN IF NOT EXISTS anniversary_message_template text DEFAULT 'শুভ অ্যানিভার্সারি, {name}! 💐 আজ {restaurant} এ celebrate করুন — আপনার জন্য {reward}। — {restaurant}';

-- 3. Track sent greetings (prevents duplicates per day)
CREATE TABLE IF NOT EXISTS public.birthday_greetings_sent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_phone text NOT NULL,
  customer_name text,
  occasion text NOT NULL CHECK (occasion IN ('birthday','anniversary')),
  reward_text text,
  message_text text,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app','whatsapp','both')),
  sent_date date NOT NULL DEFAULT CURRENT_DATE,
  whatsapp_sent boolean NOT NULL DEFAULT false,
  in_app_seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, customer_phone, occasion, sent_date)
);

CREATE INDEX IF NOT EXISTS idx_birthday_greetings_phone_date ON public.birthday_greetings_sent(customer_phone, sent_date);
CREATE INDEX IF NOT EXISTS idx_birthday_greetings_restaurant ON public.birthday_greetings_sent(restaurant_id, sent_date DESC);

ALTER TABLE public.birthday_greetings_sent ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage greetings"
  ON public.birthday_greetings_sent FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Public view own greetings by phone"
  ON public.birthday_greetings_sent FOR SELECT
  USING (true);

CREATE POLICY "Public mark in-app seen"
  ON public.birthday_greetings_sent FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Super admin view greetings"
  ON public.birthday_greetings_sent FOR SELECT
  USING (is_super_admin());

-- 4. RPC: upsert wallet DOB/anniversary (called from loyalty signup)
CREATE OR REPLACE FUNCTION public.update_wallet_dates(
  _phone text,
  _dob date,
  _anniversary date
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.customer_wallets
  SET dob = COALESCE(_dob, dob),
      anniversary = COALESCE(_anniversary, anniversary),
      updated_at = now()
  WHERE phone = _phone;
END;
$$;

-- 5. RPC: get today's greetings for a customer phone (across all restaurants they've engaged with)
CREATE OR REPLACE FUNCTION public.get_today_greetings(_phone text)
RETURNS TABLE(
  id uuid,
  restaurant_id uuid,
  restaurant_name text,
  restaurant_color text,
  occasion text,
  reward_text text,
  message_text text,
  in_app_seen boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.restaurant_id, r.name, r.primary_color, g.occasion, g.reward_text, g.message_text, g.in_app_seen
  FROM public.birthday_greetings_sent g
  JOIN public.restaurants r ON r.id = g.restaurant_id
  WHERE g.customer_phone = _phone
    AND g.sent_date = CURRENT_DATE;
$$;

-- 6. RPC: mark greeting as seen
CREATE OR REPLACE FUNCTION public.mark_greeting_seen(_greeting_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.birthday_greetings_sent
  SET in_app_seen = true
  WHERE id = _greeting_id;
$$;

-- 7. Daily generator function (called by cron) — creates greeting rows for today's birthdays/anniversaries
CREATE OR REPLACE FUNCTION public.generate_daily_greetings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _today date := CURRENT_DATE;
  _bday_count int := 0;
  _anniv_count int := 0;
BEGIN
  -- Birthdays today: match month+day; only for restaurants where customer has placed an order before
  INSERT INTO public.birthday_greetings_sent (restaurant_id, customer_phone, customer_name, occasion, reward_text, message_text, channel, sent_date)
  SELECT DISTINCT
    o.restaurant_id,
    w.phone,
    COALESCE((SELECT customer_name FROM public.orders WHERE loyalty_phone = w.phone ORDER BY created_at DESC LIMIT 1), 'প্রিয় গ্রাহক'),
    'birthday',
    COALESCE(r.birthday_reward_text, '১টি ফ্রি ডেজার্ট 🎂'),
    REPLACE(REPLACE(REPLACE(COALESCE(r.birthday_message_template,'শুভ জন্মদিন, {name}! আজ {restaurant} এ আসুন — {reward}'),
      '{name}', COALESCE((SELECT customer_name FROM public.orders WHERE loyalty_phone = w.phone ORDER BY created_at DESC LIMIT 1), 'প্রিয় গ্রাহক')),
      '{restaurant}', r.name),
      '{reward}', COALESCE(r.birthday_reward_text, '১টি ফ্রি ডেজার্ট')),
    'both',
    _today
  FROM public.customer_wallets w
  JOIN public.orders o ON o.loyalty_phone = w.phone
  JOIN public.restaurants r ON r.id = o.restaurant_id
  WHERE w.dob IS NOT NULL
    AND EXTRACT(MONTH FROM w.dob) = EXTRACT(MONTH FROM _today)
    AND EXTRACT(DAY FROM w.dob) = EXTRACT(DAY FROM _today)
    AND r.birthday_enabled = true
  ON CONFLICT (restaurant_id, customer_phone, occasion, sent_date) DO NOTHING;
  GET DIAGNOSTICS _bday_count = ROW_COUNT;

  -- Anniversaries today
  INSERT INTO public.birthday_greetings_sent (restaurant_id, customer_phone, customer_name, occasion, reward_text, message_text, channel, sent_date)
  SELECT DISTINCT
    o.restaurant_id,
    w.phone,
    COALESCE((SELECT customer_name FROM public.orders WHERE loyalty_phone = w.phone ORDER BY created_at DESC LIMIT 1), 'প্রিয় গ্রাহক'),
    'anniversary',
    COALESCE(r.anniversary_reward_text, 'বিশেষ ২০% ছাড় 💝'),
    REPLACE(REPLACE(REPLACE(COALESCE(r.anniversary_message_template,'শুভ অ্যানিভার্সারি, {name}! আজ {restaurant} — {reward}'),
      '{name}', COALESCE((SELECT customer_name FROM public.orders WHERE loyalty_phone = w.phone ORDER BY created_at DESC LIMIT 1), 'প্রিয় গ্রাহক')),
      '{restaurant}', r.name),
      '{reward}', COALESCE(r.anniversary_reward_text, 'বিশেষ ছাড়')),
    'both',
    _today
  FROM public.customer_wallets w
  JOIN public.orders o ON o.loyalty_phone = w.phone
  JOIN public.restaurants r ON r.id = o.restaurant_id
  WHERE w.anniversary IS NOT NULL
    AND EXTRACT(MONTH FROM w.anniversary) = EXTRACT(MONTH FROM _today)
    AND EXTRACT(DAY FROM w.anniversary) = EXTRACT(DAY FROM _today)
    AND r.birthday_enabled = true
  ON CONFLICT (restaurant_id, customer_phone, occasion, sent_date) DO NOTHING;
  GET DIAGNOSTICS _anniv_count = ROW_COUNT;

  RETURN jsonb_build_object('birthdays', _bday_count, 'anniversaries', _anniv_count, 'date', _today);
END;
$$;
