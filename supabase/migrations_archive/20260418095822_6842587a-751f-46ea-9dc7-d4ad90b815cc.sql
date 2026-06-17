-- 1. Extend restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS spin_win_rate numeric NOT NULL DEFAULT 1.5,
  ADD COLUMN IF NOT EXISTS spin_enabled boolean NOT NULL DEFAULT true;

-- 2. Extend platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS gift_card_tagline text DEFAULT 'তোমার পরবর্তী খাবার আরো মজাদার হোক!';

-- 3. prize_templates
CREATE TABLE IF NOT EXISTS public.prize_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  label text NOT NULL,
  type text NOT NULL CHECK (type IN ('discount_pct','discount_flat','free_item','empty')),
  value numeric NOT NULL DEFAULT 0,
  weight integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.prize_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view active prizes" ON public.prize_templates
  FOR SELECT USING (is_active = true);
CREATE POLICY "Super admin view all prizes" ON public.prize_templates
  FOR SELECT USING (is_super_admin());
CREATE POLICY "Super admin insert prizes" ON public.prize_templates
  FOR INSERT WITH CHECK (is_super_admin());
CREATE POLICY "Super admin update prizes" ON public.prize_templates
  FOR UPDATE USING (is_super_admin());
CREATE POLICY "Super admin delete prizes" ON public.prize_templates
  FOR DELETE USING (is_super_admin());

-- 4. spin_results
CREATE TABLE IF NOT EXISTS public.spin_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_phone text NOT NULL,
  prize_template_id uuid REFERENCES public.prize_templates(id) ON DELETE SET NULL,
  prize_label text NOT NULL,
  prize_type text NOT NULL,
  prize_value numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'won' CHECK (status IN ('won','lost','pending_verify','verified','rejected','redeemed')),
  social_screenshot_url text,
  social_post_url text,
  admin_note text,
  verified_by uuid,
  verified_at timestamptz,
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_spin_results_phone ON public.spin_results(customer_phone);
CREATE INDEX IF NOT EXISTS idx_spin_results_restaurant ON public.spin_results(restaurant_id, created_at DESC);
ALTER TABLE public.spin_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone view own spin by id" ON public.spin_results
  FOR SELECT USING (true);
CREATE POLICY "Owner view restaurant spins" ON public.spin_results
  FOR SELECT USING (owns_restaurant(restaurant_id));
CREATE POLICY "Super admin view all spins" ON public.spin_results
  FOR SELECT USING (is_super_admin());
CREATE POLICY "Anyone insert spin via function" ON public.spin_results
  FOR INSERT WITH CHECK (false); -- only via SECURITY DEFINER function
CREATE POLICY "Customer update own claim" ON public.spin_results
  FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Super admin update spins" ON public.spin_results
  FOR UPDATE USING (is_super_admin());

-- 5. blacklist
CREATE TABLE IF NOT EXISTS public.customer_spin_blacklist (
  phone text PRIMARY KEY,
  reason text,
  blacklisted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.customer_spin_blacklist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admin manage blacklist" ON public.customer_spin_blacklist
  FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());

-- 6. process_spin function
CREATE OR REPLACE FUNCTION public.process_spin(_order_id uuid, _phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant_id uuid;
  v_win_rate numeric;
  v_enabled boolean;
  v_existing_win uuid;
  v_blacklisted boolean;
  v_roll numeric;
  v_total_weight int;
  v_pick int;
  v_running int := 0;
  v_prize public.prize_templates;
  v_result_id uuid;
  v_phone text;
BEGIN
  v_phone := regexp_replace(COALESCE(_phone,''), '[^0-9]', '', 'g');
  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_phone');
  END IF;

  SELECT restaurant_id INTO v_restaurant_id FROM public.orders WHERE id = _order_id;
  IF v_restaurant_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'order_not_found');
  END IF;

  SELECT spin_win_rate, spin_enabled INTO v_win_rate, v_enabled
    FROM public.restaurants WHERE id = v_restaurant_id;
  IF NOT COALESCE(v_enabled, true) THEN
    RETURN jsonb_build_object('success', false, 'error', 'spin_disabled');
  END IF;

  -- Already won/claimed somewhere? (lifetime once)
  SELECT id INTO v_existing_win FROM public.spin_results
    WHERE customer_phone = v_phone AND status IN ('won','pending_verify','verified','redeemed')
    LIMIT 1;
  IF v_existing_win IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_won');
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.customer_spin_blacklist WHERE phone = v_phone) INTO v_blacklisted;
  IF v_blacklisted THEN
    RETURN jsonb_build_object('success', false, 'error', 'blacklisted');
  END IF;

  -- Roll for win
  v_roll := random() * 100;
  IF v_roll > COALESCE(v_win_rate, 1.5) THEN
    -- Pick an "empty" template if exists, else create generic loss record
    SELECT * INTO v_prize FROM public.prize_templates
      WHERE is_active = true AND type = 'empty'
        AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id)
      ORDER BY random() LIMIT 1;

    INSERT INTO public.spin_results
      (restaurant_id, order_id, customer_phone, prize_template_id, prize_label, prize_type, prize_value, status)
    VALUES
      (v_restaurant_id, _order_id, v_phone, v_prize.id,
       COALESCE(v_prize.label,'Better luck next time'), 'empty', 0, 'lost')
    RETURNING id INTO v_result_id;

    RETURN jsonb_build_object('success', true, 'won', false, 'result_id', v_result_id,
      'prize_label', COALESCE(v_prize.label,'Better luck next time'));
  END IF;

  -- Winner: weighted pick from non-empty active prizes
  SELECT COALESCE(SUM(weight),0) INTO v_total_weight
    FROM public.prize_templates
    WHERE is_active = true AND type <> 'empty'
      AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id);

  IF v_total_weight <= 0 THEN
    -- No prizes configured → treat as loss
    INSERT INTO public.spin_results
      (restaurant_id, order_id, customer_phone, prize_label, prize_type, prize_value, status)
    VALUES
      (v_restaurant_id, _order_id, v_phone, 'Better luck next time', 'empty', 0, 'lost')
    RETURNING id INTO v_result_id;
    RETURN jsonb_build_object('success', true, 'won', false, 'result_id', v_result_id,
      'prize_label', 'Better luck next time');
  END IF;

  v_pick := floor(random() * v_total_weight)::int + 1;
  FOR v_prize IN
    SELECT * FROM public.prize_templates
    WHERE is_active = true AND type <> 'empty'
      AND (restaurant_id IS NULL OR restaurant_id = v_restaurant_id)
    ORDER BY id
  LOOP
    v_running := v_running + v_prize.weight;
    IF v_pick <= v_running THEN EXIT; END IF;
  END LOOP;

  INSERT INTO public.spin_results
    (restaurant_id, order_id, customer_phone, prize_template_id, prize_label, prize_type, prize_value, status)
  VALUES
    (v_restaurant_id, _order_id, v_phone, v_prize.id, v_prize.label, v_prize.type, v_prize.value, 'won')
  RETURNING id INTO v_result_id;

  RETURN jsonb_build_object('success', true, 'won', true, 'result_id', v_result_id,
    'prize_label', v_prize.label, 'prize_type', v_prize.type, 'prize_value', v_prize.value);
END;
$$;

-- 7. Owner can update own restaurant's spin settings (already covered by Owner update own restaurant)

-- 8. Storage bucket for screenshots
INSERT INTO storage.buckets (id, name, public)
VALUES ('spin-screenshots', 'spin-screenshots', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read spin screenshots" ON storage.objects
  FOR SELECT USING (bucket_id = 'spin-screenshots');
CREATE POLICY "Anyone upload spin screenshots" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'spin-screenshots');

-- 9. Seed default global prize templates
INSERT INTO public.prize_templates (restaurant_id, label, type, value, weight, is_active) VALUES
  (NULL, '10% Off', 'discount_pct', 10, 30, true),
  (NULL, '20% Off', 'discount_pct', 20, 10, true),
  (NULL, '5% Off', 'discount_pct', 5, 40, true),
  (NULL, '৳50 Off', 'discount_flat', 50, 15, true),
  (NULL, '৳100 Off', 'discount_flat', 100, 5, true),
  (NULL, 'Free Drink 🥤', 'free_item', 0, 10, true),
  (NULL, 'Better luck next time', 'empty', 0, 1, true),
  (NULL, 'So close!', 'empty', 0, 1, true),
  (NULL, 'Try again next visit', 'empty', 0, 1, true)
ON CONFLICT DO NOTHING;