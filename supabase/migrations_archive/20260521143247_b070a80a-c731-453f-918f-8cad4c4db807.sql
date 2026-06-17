
-- 1. Earnings breakdown on each COD/delivery row
ALTER TABLE public.rider_cod_ledger
  ADD COLUMN IF NOT EXISTS base_payout numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tip_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bonus_amount numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_amount numeric(10,2) NOT NULL DEFAULT 0;

-- Backfill: existing rows treat full earning as base_payout
UPDATE public.rider_cod_ledger
  SET base_payout = earning
  WHERE base_payout = 0 AND earning > 0;

-- 2. Rider targets + streak
CREATE TABLE IF NOT EXISTS public.rider_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL UNIQUE REFERENCES public.riders(id) ON DELETE CASCADE,
  daily_target int NOT NULL DEFAULT 10,
  weekly_target int NOT NULL DEFAULT 50,
  current_streak int NOT NULL DEFAULT 0,
  longest_streak int NOT NULL DEFAULT 0,
  last_completed_date date,
  streak_bonus_amount numeric(10,2) NOT NULL DEFAULT 50,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rider_targets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "rider_targets_select_own"
  ON public.rider_targets FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_targets.rider_id AND r.user_id = auth.uid())
    OR has_role(auth.uid(), 'super_admin'::app_role)
    OR has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "rider_targets_update_own"
  ON public.rider_targets FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_targets.rider_id AND r.user_id = auth.uid())
    OR has_role(auth.uid(), 'super_admin'::app_role)
    OR has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "rider_targets_insert_own"
  ON public.rider_targets FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.riders r WHERE r.id = rider_targets.rider_id AND r.user_id = auth.uid())
    OR has_role(auth.uid(), 'super_admin'::app_role)
    OR has_role(auth.uid(), 'admin'::app_role)
  );

-- 3. Streak update helper — call after a delivery is marked done
CREATE OR REPLACE FUNCTION public.bump_rider_streak(_rider_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_target int;
  v_count int;
  v_last date;
  v_streak int;
  v_longest int;
BEGIN
  INSERT INTO public.rider_targets (rider_id) VALUES (_rider_id)
    ON CONFLICT (rider_id) DO NOTHING;

  SELECT daily_target, last_completed_date, current_streak, longest_streak
    INTO v_target, v_last, v_streak, v_longest
    FROM public.rider_targets WHERE rider_id = _rider_id;

  -- count today's delivered/picked_up orders for this rider
  SELECT COUNT(*) INTO v_count
    FROM public.online_orders
   WHERE rider_id = _rider_id
     AND status IN ('delivered','picked_up')
     AND (delivered_at AT TIME ZONE 'Asia/Dhaka')::date = v_today;

  IF v_count >= v_target AND (v_last IS NULL OR v_last < v_today) THEN
    IF v_last = v_today - 1 THEN
      v_streak := v_streak + 1;
    ELSE
      v_streak := 1;
    END IF;
    IF v_streak > v_longest THEN v_longest := v_streak; END IF;
    UPDATE public.rider_targets
      SET current_streak = v_streak,
          longest_streak = v_longest,
          last_completed_date = v_today,
          updated_at = now()
      WHERE rider_id = _rider_id;
  ELSIF v_last IS NOT NULL AND v_last < v_today - 1 THEN
    UPDATE public.rider_targets
      SET current_streak = 0, updated_at = now()
      WHERE rider_id = _rider_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.bump_rider_streak(uuid) TO authenticated;
