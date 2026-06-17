
-- ═══════════════════════════════════════════════════════════════
-- KITCHEN / RESTAURANT LOGIC + PAYMENT REFUND + BUSINESS ANALYTICS
-- ═══════════════════════════════════════════════════════════════

-- 1. KITCHEN CAPACITY + AUTO-BUSY ───────────────────────────────
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS kitchen_capacity int NOT NULL DEFAULT 8,
  ADD COLUMN IF NOT EXISTS is_busy_auto boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_busy_manual boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS open_time time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS close_time time NOT NULL DEFAULT '23:00';

-- 2. MENU ITEM PREP TIME + COMPLEXITY ───────────────────────────
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS complexity text NOT NULL DEFAULT 'simple',
  ADD COLUMN IF NOT EXISTS prep_time_minutes int NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS order_count_total int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_count_30d int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS auto_hidden boolean NOT NULL DEFAULT false;

-- 3. RESTAURANT OPEN/CAPACITY/PREP-TIME RPC ─────────────────────
CREATE OR REPLACE FUNCTION public.can_accept_order(_restaurant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r RECORD;
  active_count int;
  is_open boolean;
  now_dhaka time;
BEGIN
  SELECT * INTO r FROM restaurants WHERE id = _restaurant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('can_accept', false, 'reason', 'restaurant_not_found');
  END IF;

  -- Suspended/disabled
  IF r.is_suspended OR NOT r.online_enabled THEN
    RETURN jsonb_build_object('can_accept', false, 'reason', 'restaurant_offline');
  END IF;

  -- Open hours check (Asia/Dhaka)
  now_dhaka := (now() AT TIME ZONE 'Asia/Dhaka')::time;
  IF r.open_time <= r.close_time THEN
    is_open := now_dhaka BETWEEN r.open_time AND r.close_time;
  ELSE
    is_open := now_dhaka >= r.open_time OR now_dhaka <= r.close_time;
  END IF;
  IF NOT is_open THEN
    RETURN jsonb_build_object('can_accept', false, 'reason', 'outside_hours',
      'open_time', r.open_time, 'close_time', r.close_time);
  END IF;

  -- Manual busy
  IF r.is_busy_manual THEN
    RETURN jsonb_build_object('can_accept', false, 'reason', 'manual_busy');
  END IF;

  -- Capacity check
  SELECT COUNT(*) INTO active_count
  FROM online_orders
  WHERE restaurant_id = _restaurant_id
    AND status IN ('pending','confirmed','preparing');

  IF active_count >= r.kitchen_capacity THEN
    UPDATE restaurants SET is_busy_auto = true WHERE id = _restaurant_id AND NOT is_busy_auto;
    RETURN jsonb_build_object('can_accept', false, 'reason', 'kitchen_full',
      'active', active_count, 'capacity', r.kitchen_capacity);
  ELSE
    IF r.is_busy_auto AND active_count < r.kitchen_capacity - 1 THEN
      UPDATE restaurants SET is_busy_auto = false WHERE id = _restaurant_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('can_accept', true, 'active', active_count, 'capacity', r.kitchen_capacity);
END;
$$;

-- 4. CALCULATE ORDER PREP TIME ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.calculate_order_prep_time(_items jsonb)
RETURNS int
LANGUAGE plpgsql
STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  total_minutes int := 0;
  item_record jsonb;
  item_id uuid;
  item_prep int;
  item_qty int;
BEGIN
  FOR item_record IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    BEGIN
      item_id := (item_record->>'menu_item_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      item_id := NULL;
    END;
    item_qty := COALESCE((item_record->>'quantity')::int, 1);

    IF item_id IS NOT NULL THEN
      SELECT prep_time_minutes INTO item_prep FROM menu_items WHERE id = item_id;
      IF item_prep IS NULL THEN item_prep := 12; END IF;
    ELSE
      item_prep := 12;
    END IF;

    total_minutes := GREATEST(total_minutes, item_prep);
  END LOOP;

  RETURN GREATEST(total_minutes, 10);
END;
$$;

-- 5. POPULARITY TRIGGER — update counts when order delivered ────
CREATE OR REPLACE FUNCTION public.bump_menu_popularity()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  item_record jsonb;
  item_id uuid;
  item_qty int;
BEGIN
  IF NEW.status = 'delivered' AND (OLD.status IS NULL OR OLD.status <> 'delivered') THEN
    FOR item_record IN SELECT * FROM jsonb_array_elements(COALESCE(NEW.items, '[]'::jsonb))
    LOOP
      BEGIN
        item_id := (item_record->>'menu_item_id')::uuid;
      EXCEPTION WHEN OTHERS THEN
        CONTINUE;
      END;
      item_qty := COALESCE((item_record->>'quantity')::int, 1);
      IF item_id IS NOT NULL THEN
        UPDATE menu_items
          SET order_count_total = order_count_total + item_qty
          WHERE id = item_id;
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bump_menu_popularity ON public.online_orders;
CREATE TRIGGER trg_bump_menu_popularity
AFTER UPDATE ON public.online_orders
FOR EACH ROW EXECUTE FUNCTION public.bump_menu_popularity();

-- 6. NIGHTLY RECOMPUTE OF 30D COUNTS + AUTO-HIDE ────────────────
CREATE OR REPLACE FUNCTION public.recompute_menu_popularity_30d()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  WITH item_counts AS (
    SELECT
      (i.value->>'menu_item_id')::uuid AS menu_item_id,
      SUM(COALESCE((i.value->>'quantity')::int, 1)) AS qty
    FROM online_orders o
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) i
    WHERE o.status = 'delivered'
      AND o.delivered_at >= now() - interval '30 days'
      AND (i.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
    GROUP BY 1
  )
  UPDATE menu_items m
  SET order_count_30d = COALESCE(c.qty, 0),
      auto_hidden = (COALESCE(c.qty, 0) < 5 AND m.created_at < now() - interval '30 days')
  FROM (SELECT id FROM menu_items) ids
  LEFT JOIN item_counts c ON c.menu_item_id = ids.id
  WHERE m.id = ids.id;
END;
$$;

-- 7. PAYMENT / REFUND RPC ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.process_order_refund(
  _order_id uuid,
  _reason text DEFAULT 'cancelled'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  o RECORD;
  refund_percent int := 0;
  refund_amount numeric := 0;
  refund_method text;
BEGIN
  SELECT * INTO o FROM online_orders WHERE id = _order_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_found');
  END IF;

  IF o.refund_status IN ('refunded','partially_refunded') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_refunded');
  END IF;

  -- Refund schedule
  IF o.status IN ('pending') THEN
    refund_percent := 100;
  ELSIF o.status IN ('confirmed','preparing') THEN
    refund_percent := 75;
  ELSIF o.status IN ('ready','picked_up','on_the_way') THEN
    refund_percent := 50;
  ELSIF o.status = 'delivered' AND _reason IN ('wrong_item','damaged','missing') THEN
    refund_percent := 100;
  ELSE
    refund_percent := 0;
  END IF;

  refund_amount := ROUND((o.total * refund_percent / 100.0)::numeric, 2);

  -- Determine refund method
  IF o.payment_method = 'cod' THEN
    refund_method := CASE WHEN o.payment_received THEN 'wallet_credit' ELSE 'none_required' END;
  ELSE
    refund_method := 'original_method';
  END IF;

  -- Credit wallet (if exists)
  IF refund_amount > 0 AND o.user_id IS NOT NULL THEN
    INSERT INTO wallet_transactions(user_id, amount, type, reference_type, reference_id, description)
    VALUES (o.user_id, refund_amount, 'credit', 'refund', o.id,
            'Order #'||o.order_code||' refund ('||refund_percent||'%)')
    ON CONFLICT DO NOTHING;
  END IF;

  UPDATE online_orders
  SET refund_status = CASE WHEN refund_percent = 100 THEN 'refunded'
                           WHEN refund_percent > 0 THEN 'partially_refunded'
                           ELSE 'denied' END,
      cancelled_at = COALESCE(cancelled_at, now()),
      status = CASE WHEN o.status NOT IN ('delivered') THEN 'cancelled'::online_order_status ELSE o.status END
  WHERE id = _order_id;

  -- Bonus coupon for wrong-item delivered case
  IF _reason = 'wrong_item' AND o.status = 'delivered' THEN
    BEGIN
      INSERT INTO online_promo_codes(code, discount_amount, discount_type, max_uses, expires_at, customer_phone, restaurant_id, is_active)
      VALUES ('WRONG'||substr(o.order_code, length(o.order_code)-3), 50, 'flat', 1, now()+interval '30 days', o.customer_phone, o.restaurant_id, true);
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'refund_percent', refund_percent,
    'refund_amount', refund_amount,
    'refund_method', refund_method,
    'reason_used', _reason
  );
END;
$$;

-- 8. HIGH-VALUE COD FLAGGING ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.flag_high_value_cod()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.payment_method = 'cod' AND NEW.total >= 1500 THEN
    NEW.fraud_flags := COALESCE(NEW.fraud_flags, '{}'::jsonb) || jsonb_build_object(
      'high_value_cod', true,
      'requires_verification', true,
      'flagged_at', now()
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_flag_high_value_cod ON public.online_orders;
CREATE TRIGGER trg_flag_high_value_cod
BEFORE INSERT ON public.online_orders
FOR EACH ROW EXECUTE FUNCTION public.flag_high_value_cod();

-- 9. BUSINESS KPI VIEW ──────────────────────────────────────────
CREATE OR REPLACE VIEW public.business_kpi_summary AS
WITH
orders_30d AS (
  SELECT * FROM online_orders WHERE created_at >= now() - interval '30 days'
),
orders_today AS (
  SELECT * FROM online_orders WHERE created_at >= (now() AT TIME ZONE 'Asia/Dhaka')::date
),
delivered_30d AS (
  SELECT * FROM orders_30d WHERE status = 'delivered'
),
repeat_customers AS (
  SELECT customer_phone, COUNT(*) AS orders
  FROM delivered_30d
  GROUP BY customer_phone
  HAVING COUNT(*) > 1
),
all_customers_30d AS (
  SELECT DISTINCT customer_phone FROM delivered_30d
),
churned AS (
  -- customer who ordered 31-60 days ago but not in last 30
  SELECT DISTINCT customer_phone FROM online_orders
  WHERE status = 'delivered'
    AND created_at BETWEEN now() - interval '60 days' AND now() - interval '30 days'
    AND customer_phone NOT IN (SELECT customer_phone FROM all_customers_30d)
),
prev_period_customers AS (
  SELECT DISTINCT customer_phone FROM online_orders
  WHERE status = 'delivered'
    AND created_at BETWEEN now() - interval '60 days' AND now() - interval '30 days'
)
SELECT
  (SELECT COUNT(DISTINCT customer_phone) FROM orders_today) AS dau,
  (SELECT COUNT(DISTINCT customer_phone) FROM orders_30d)    AS mau,
  (SELECT COALESCE(AVG(total), 0) FROM delivered_30d)         AS aov,
  (SELECT COALESCE(SUM(total), 0) FROM delivered_30d)         AS gmv_30d,
  (SELECT COUNT(*) FROM delivered_30d)                         AS delivered_count_30d,
  (SELECT COUNT(*) FROM orders_30d)                            AS total_orders_30d,
  CASE WHEN (SELECT COUNT(*) FROM orders_30d) > 0
    THEN ROUND(100.0 * (SELECT COUNT(*) FROM delivered_30d) / (SELECT COUNT(*) FROM orders_30d), 2)
    ELSE 0 END                                                 AS delivery_success_rate,
  (SELECT COALESCE(AVG(actual_delivery_minutes), 0) FROM delivered_30d
    WHERE actual_delivery_minutes IS NOT NULL)                 AS avg_delivery_minutes,
  CASE WHEN (SELECT COUNT(*) FROM all_customers_30d) > 0
    THEN ROUND(100.0 * (SELECT COUNT(*) FROM repeat_customers) / (SELECT COUNT(*) FROM all_customers_30d), 2)
    ELSE 0 END                                                 AS repeat_order_rate,
  CASE WHEN (SELECT COUNT(*) FROM prev_period_customers) > 0
    THEN ROUND(100.0 * (SELECT COUNT(*) FROM churned) / (SELECT COUNT(*) FROM prev_period_customers), 2)
    ELSE 0 END                                                 AS churn_rate,
  (SELECT COUNT(*) FROM orders_30d WHERE status = 'cancelled')  AS cancelled_30d,
  CASE WHEN (SELECT COUNT(*) FROM orders_30d) > 0
    THEN ROUND(100.0 * (SELECT COUNT(*) FROM orders_30d WHERE status = 'cancelled')
               / (SELECT COUNT(*) FROM orders_30d), 2)
    ELSE 0 END                                                 AS cancellation_rate,
  -- CLV proxy: avg orders per customer * AOV in last 90 days
  (SELECT COALESCE(AVG(c.orders), 0) * COALESCE((SELECT AVG(total) FROM delivered_30d), 0)
    FROM (
      SELECT customer_phone, COUNT(*) AS orders
      FROM online_orders
      WHERE status = 'delivered' AND created_at >= now() - interval '90 days'
      GROUP BY customer_phone
    ) c)                                                       AS clv_estimate,
  -- Rider utilization
  (SELECT
    CASE WHEN COUNT(*) > 0 THEN
      ROUND(100.0 * COUNT(*) FILTER (WHERE r.total_deliveries > 0) / COUNT(*), 2)
    ELSE 0 END
    FROM riders r WHERE r.is_active = true)                    AS rider_utilization_rate;

-- View access (read-only summary, but restrict to admins via role check in app)
GRANT SELECT ON public.business_kpi_summary TO authenticated;

-- 10. POPULAR MENU ITEMS VIEW ───────────────────────────────────
CREATE OR REPLACE VIEW public.popular_menu_items AS
SELECT
  id, restaurant_id, name, name_bn, price, image,
  order_count_30d, order_count_total,
  CASE
    WHEN order_count_total >= 100 THEN 'popular'
    WHEN order_count_30d >= 20  THEN 'trending'
    ELSE 'normal'
  END AS popularity_badge
FROM menu_items
WHERE is_available = true AND NOT auto_hidden;

GRANT SELECT ON public.popular_menu_items TO anon, authenticated;
