-- ========== ENUMS ==========
DO $$ BEGIN
  CREATE TYPE public.cash_shift_status AS ENUM ('open', 'closed', 'reconciled');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE public.cash_movement_type AS ENUM ('paid_out', 'cash_drop', 'refund', 'expense', 'other');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ========== STAFF LOCK COLUMNS ==========
ALTER TABLE public.staff_members
  ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_reason text,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz;

-- ========== CASH SHIFTS ==========
CREATE TABLE IF NOT EXISTS public.cash_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  opened_by_staff_id uuid REFERENCES public.staff_members(id),
  opened_by_user_id uuid,
  closed_by_staff_id uuid REFERENCES public.staff_members(id),
  closed_by_user_id uuid,
  opening_cash numeric NOT NULL DEFAULT 0,
  expected_cash numeric NOT NULL DEFAULT 0,
  actual_cash numeric,
  variance numeric,
  total_sales numeric NOT NULL DEFAULT 0,
  cash_sales numeric NOT NULL DEFAULT 0,
  bkash_sales numeric NOT NULL DEFAULT 0,
  nagad_sales numeric NOT NULL DEFAULT 0,
  card_sales numeric NOT NULL DEFAULT 0,
  other_sales numeric NOT NULL DEFAULT 0,
  order_count integer NOT NULL DEFAULT 0,
  status public.cash_shift_status NOT NULL DEFAULT 'open',
  notes text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_shifts_rest ON public.cash_shifts(restaurant_id, status, opened_at DESC);

-- Only one open shift per restaurant
CREATE UNIQUE INDEX IF NOT EXISTS uniq_open_shift_per_rest 
  ON public.cash_shifts(restaurant_id) WHERE status = 'open';

ALTER TABLE public.cash_shifts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage cash shifts" ON public.cash_shifts
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Staff view own restaurant shifts" ON public.cash_shifts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.restaurant_id = cash_shifts.restaurant_id
              AND sm.user_id = auth.uid())
  );

CREATE POLICY "Staff open shift" ON public.cash_shifts
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.restaurant_id = cash_shifts.restaurant_id
              AND sm.user_id = auth.uid()
              AND sm.is_active = true
              AND sm.is_locked = false)
  );

CREATE POLICY "Staff close own shift" ON public.cash_shifts
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.id = cash_shifts.opened_by_staff_id
              AND sm.user_id = auth.uid()
              AND sm.is_locked = false)
  );

CREATE POLICY "Super admin view all shifts" ON public.cash_shifts
  FOR SELECT USING (is_super_admin());

-- ========== CASH SHIFT MOVEMENTS ==========
CREATE TABLE IF NOT EXISTS public.cash_shift_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id uuid NOT NULL REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  type public.cash_movement_type NOT NULL,
  amount numeric NOT NULL,
  reason text,
  recorded_by_staff_id uuid REFERENCES public.staff_members(id),
  recorded_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movements_shift ON public.cash_shift_movements(shift_id, created_at DESC);

ALTER TABLE public.cash_shift_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manage movements" ON public.cash_shift_movements
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Staff insert movement to open shift" ON public.cash_shift_movements
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.cash_shifts cs
            JOIN public.staff_members sm ON sm.restaurant_id = cs.restaurant_id
            WHERE cs.id = cash_shift_movements.shift_id
              AND cs.status = 'open'
              AND sm.user_id = auth.uid()
              AND sm.is_locked = false)
  );

CREATE POLICY "Staff view own restaurant movements" ON public.cash_shift_movements
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.staff_members sm
            WHERE sm.restaurant_id = cash_shift_movements.restaurant_id
              AND sm.user_id = auth.uid())
  );

CREATE POLICY "Super admin view movements" ON public.cash_shift_movements
  FOR SELECT USING (is_super_admin());

-- ========== DAILY CASH REPORTS ==========
CREATE TABLE IF NOT EXISTS public.daily_cash_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  cash_total numeric NOT NULL DEFAULT 0,
  bkash_total numeric NOT NULL DEFAULT 0,
  nagad_total numeric NOT NULL DEFAULT 0,
  card_total numeric NOT NULL DEFAULT 0,
  other_total numeric NOT NULL DEFAULT 0,
  pos_sales_total numeric NOT NULL DEFAULT 0,
  qr_orders_total numeric NOT NULL DEFAULT 0,
  grand_total numeric NOT NULL DEFAULT 0,
  expected_cash numeric NOT NULL DEFAULT 0,
  actual_cash numeric,
  variance numeric,
  order_count integer NOT NULL DEFAULT 0,
  pos_count integer NOT NULL DEFAULT 0,
  qr_count integer NOT NULL DEFAULT 0,
  shift_count integer NOT NULL DEFAULT 0,
  notification_sent boolean NOT NULL DEFAULT false,
  notification_channels text[] NOT NULL DEFAULT ARRAY[]::text[],
  generated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_daily_report ON public.daily_cash_reports(restaurant_id, report_date);
CREATE INDEX IF NOT EXISTS idx_daily_reports_rest ON public.daily_cash_reports(restaurant_id, report_date DESC);

ALTER TABLE public.daily_cash_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view daily reports" ON public.daily_cash_reports
  FOR SELECT USING (owns_restaurant(restaurant_id));

CREATE POLICY "Owner manage daily reports" ON public.daily_cash_reports
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Super admin view daily reports" ON public.daily_cash_reports
  FOR SELECT USING (is_super_admin());

-- Block direct staff insert (system/edge function only via owner context)
-- Owner manage policy above already covers owner inserts.

-- ========== TRIGGERS ==========
-- updated_at on cash_shifts
CREATE OR REPLACE FUNCTION public.touch_cash_shifts_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_touch_cash_shifts ON public.cash_shifts;
CREATE TRIGGER trg_touch_cash_shifts
  BEFORE UPDATE ON public.cash_shifts
  FOR EACH ROW EXECUTE FUNCTION public.touch_cash_shifts_updated_at();

-- Auto-compute variance when actual_cash is set on close
CREATE OR REPLACE FUNCTION public.compute_shift_variance()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.actual_cash IS NOT NULL THEN
    NEW.variance = NEW.actual_cash - NEW.expected_cash;
  END IF;
  IF NEW.status = 'closed' AND NEW.closed_at IS NULL THEN
    NEW.closed_at = now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_compute_variance ON public.cash_shifts;
CREATE TRIGGER trg_compute_variance
  BEFORE INSERT OR UPDATE ON public.cash_shifts
  FOR EACH ROW EXECUTE FUNCTION public.compute_shift_variance();

-- Auto-lock staff if variance > 100 BDT short on close
CREATE OR REPLACE FUNCTION public.auto_lock_staff_on_variance()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'closed' 
     AND OLD.status = 'open'
     AND NEW.variance IS NOT NULL 
     AND NEW.variance < -100
     AND NEW.opened_by_staff_id IS NOT NULL THEN
    UPDATE public.staff_members
       SET is_locked = true,
           locked_reason = 'Cash variance: ৳' || NEW.variance::text || ' on shift ' || NEW.id::text,
           locked_at = now()
     WHERE id = NEW.opened_by_staff_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_auto_lock_staff ON public.cash_shifts;
CREATE TRIGGER trg_auto_lock_staff
  AFTER UPDATE ON public.cash_shifts
  FOR EACH ROW EXECUTE FUNCTION public.auto_lock_staff_on_variance();