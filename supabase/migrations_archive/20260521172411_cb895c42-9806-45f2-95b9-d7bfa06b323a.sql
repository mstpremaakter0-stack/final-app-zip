
CREATE TABLE IF NOT EXISTS public.customer_behavior_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('view','order','skip','dwell','search','add_to_cart','abandon')),
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category text, cuisine text, hour_of_day int,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cbe_phone_time ON public.customer_behavior_events(customer_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cbe_item ON public.customer_behavior_events(menu_item_id);
ALTER TABLE public.customer_behavior_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read all behavior" ON public.customer_behavior_events;
CREATE POLICY "Admins read all behavior" ON public.customer_behavior_events FOR SELECT
USING (public.is_admin_or_super_admin(auth.uid()));
DROP POLICY IF EXISTS "Anyone can insert via RPC" ON public.customer_behavior_events;
CREATE POLICY "Anyone can insert via RPC" ON public.customer_behavior_events FOR INSERT WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.customer_preferences (
  customer_phone text PRIMARY KEY,
  favorite_cuisines text[] NOT NULL DEFAULT '{}',
  favorite_categories text[] NOT NULL DEFAULT '{}',
  avg_spend numeric NOT NULL DEFAULT 0,
  total_orders int NOT NULL DEFAULT 0,
  peak_hour int, last_ordered_at timestamptz,
  skipped_items uuid[] NOT NULL DEFAULT '{}',
  dwell_seconds int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.customer_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read prefs" ON public.customer_preferences;
CREATE POLICY "Admins read prefs" ON public.customer_preferences FOR SELECT
USING (public.is_admin_or_super_admin(auth.uid()));
DROP POLICY IF EXISTS "Insert prefs via RPC" ON public.customer_preferences;
CREATE POLICY "Insert prefs via RPC" ON public.customer_preferences FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Update prefs via RPC" ON public.customer_preferences;
CREATE POLICY "Update prefs via RPC" ON public.customer_preferences FOR UPDATE USING (true);

CREATE OR REPLACE VIEW public.restaurant_ranking_score AS
WITH stats AS (
  SELECT r.id AS restaurant_id, r.name, r.logo_url, r.online_categories, r.created_at, r.online_enabled, r.is_suspended,
    COALESCE(AVG(rev.rating), 0)::numeric AS rating_avg,
    COUNT(DISTINCT o.id) FILTER (WHERE o.status = 'delivered' AND o.created_at >= now() - interval '30 days') AS orders_30d,
    COALESCE(AVG(o.actual_delivery_minutes) FILTER (WHERE o.actual_delivery_minutes IS NOT NULL), 35) AS avg_delivery_minutes,
    COUNT(o.id) FILTER (WHERE o.status = 'delivered' AND o.created_at >= now() - interval '30 days')::numeric
      / NULLIF(COUNT(o.id) FILTER (WHERE o.created_at >= now() - interval '30 days'), 0)::numeric * 100 AS acceptance_pct,
    COUNT(DISTINCT o.id) FILTER (WHERE o.created_at >= now() - interval '24 hours') AS orders_today
  FROM restaurants r
  LEFT JOIN online_orders o ON o.restaurant_id = r.id
  LEFT JOIN online_order_reviews rev ON rev.online_order_id = o.id
  GROUP BY r.id
)
SELECT restaurant_id, name, logo_url, online_categories,
  ROUND(rating_avg, 2) AS rating_avg, orders_30d,
  ROUND(avg_delivery_minutes::numeric, 1) AS avg_delivery_minutes,
  ROUND(COALESCE(acceptance_pct, 0), 1) AS acceptance_pct, orders_today,
  (created_at >= now() - interval '30 days') AS is_new,
  (avg_delivery_minutes <= 25) AS is_fast,
  (orders_today >= 10) AS is_trending,
  ROUND((
    LEAST(rating_avg, 5) / 5.0 * 35.0
    + LEAST(orders_30d::numeric / 100.0, 1.0) * 25.0
    + GREATEST(0, (60.0 - avg_delivery_minutes) / 60.0) * 20.0
    + LEAST(COALESCE(acceptance_pct, 0) / 100.0, 1.0) * 10.0
  )::numeric, 2)
  * CASE WHEN created_at >= now() - interval '30 days' THEN 1.10 ELSE 1.0 END
  * CASE WHEN avg_delivery_minutes <= 25 THEN 1.05 ELSE 1.0 END
  * CASE WHEN orders_today >= 10 THEN 1.08 ELSE 1.0 END
  AS ranking_score
FROM stats WHERE online_enabled = true AND is_suspended = false;
ALTER VIEW public.restaurant_ranking_score SET (security_invoker = true);
GRANT SELECT ON public.restaurant_ranking_score TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.smart_search_menu(
  _q text, _max_delivery_minutes int DEFAULT NULL, _min_rating numeric DEFAULT NULL,
  _min_price numeric DEFAULT NULL, _max_price numeric DEFAULT NULL,
  _customer_lat numeric DEFAULT NULL, _customer_lng numeric DEFAULT NULL,
  _max_distance_km numeric DEFAULT NULL, _limit int DEFAULT 30
)
RETURNS TABLE(
  menu_item_id uuid, restaurant_id uuid, item_name text, restaurant_name text,
  category text, price numeric, image text, rating numeric, avg_delivery_minutes numeric,
  distance_km numeric, ranking_score numeric, match_priority int, match_reason text, is_open boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  q text := lower(trim(COALESCE(_q, '')));
  now_dhaka time := (now() AT TIME ZONE 'Asia/Dhaka')::time;
BEGIN
  RETURN QUERY
  WITH menu_match AS (
    SELECT m.id AS mid, m.restaurant_id AS rid, m.name AS iname, r.name AS rname,
      m.category AS cat, COALESCE(m.online_price, m.price) AS pr, COALESCE(m.online_image, m.image) AS img,
      r.latitude AS lat, r.longitude AS lng, r.open_time AS ot, r.close_time AS ct,
      r.is_busy_manual AS bm, r.is_busy_auto AS ba,
      CASE
        WHEN q <> '' AND lower(m.name) = q THEN 1
        WHEN q <> '' AND lower(m.name) LIKE '%' || q || '%' THEN 2
        WHEN q <> '' AND lower(r.name) LIKE '%' || q || '%' THEN 3
        WHEN q <> '' AND lower(m.category) LIKE '%' || q || '%' THEN 4
        ELSE 5
      END AS mp,
      CASE
        WHEN q <> '' AND lower(m.name) = q THEN 'Exact match'
        WHEN q <> '' AND lower(m.name) LIKE '%' || q || '%' THEN 'Item match'
        WHEN q <> '' AND lower(r.name) LIKE '%' || q || '%' THEN 'Restaurant match'
        WHEN q <> '' AND lower(m.category) LIKE '%' || q || '%' THEN 'Category match'
        ELSE 'Recommended'
      END AS mr
    FROM menu_items m
    JOIN restaurants r ON r.id = m.restaurant_id
    WHERE m.is_available = true AND NOT m.auto_hidden AND m.is_online_enabled = true
      AND r.online_enabled = true AND r.is_suspended = false
      AND (q = '' OR lower(m.name) LIKE '%' || q || '%'
            OR lower(r.name) LIKE '%' || q || '%'
            OR lower(m.category) LIKE '%' || q || '%')
  ),
  enriched AS (
    SELECT mm.*, rs.rating_avg AS rt, rs.avg_delivery_minutes AS adm, rs.ranking_score AS rscore,
      CASE
        WHEN mm.bm OR mm.ba THEN false
        WHEN mm.ot <= mm.ct THEN now_dhaka BETWEEN mm.ot AND mm.ct
        ELSE now_dhaka >= mm.ot OR now_dhaka <= mm.ct
      END AS isopen,
      CASE
        WHEN _customer_lat IS NOT NULL AND _customer_lng IS NOT NULL AND mm.lat IS NOT NULL AND mm.lng IS NOT NULL THEN
          (6371 * acos(LEAST(1.0, GREATEST(-1.0,
            cos(radians(_customer_lat)) * cos(radians(mm.lat))
            * cos(radians(mm.lng) - radians(_customer_lng))
            + sin(radians(_customer_lat)) * sin(radians(mm.lat))))))::numeric
        ELSE NULL
      END AS dist
    FROM menu_match mm
    LEFT JOIN restaurant_ranking_score rs ON rs.restaurant_id = mm.rid
  )
  SELECT e.mid, e.rid, e.iname, e.rname, e.cat, e.pr, e.img,
    ROUND(COALESCE(e.rt, 0), 2), ROUND(COALESCE(e.adm, 0), 1),
    CASE WHEN e.dist IS NULL THEN NULL ELSE ROUND(e.dist, 2) END,
    ROUND(COALESCE(e.rscore, 0), 2), e.mp, e.mr, e.isopen
  FROM enriched e
  WHERE (_max_delivery_minutes IS NULL OR COALESCE(e.adm, 99) <= _max_delivery_minutes)
    AND (_min_rating IS NULL OR COALESCE(e.rt, 0) >= _min_rating)
    AND (_min_price IS NULL OR e.pr >= _min_price)
    AND (_max_price IS NULL OR e.pr <= _max_price)
    AND (_max_distance_km IS NULL OR e.dist IS NULL OR e.dist <= _max_distance_km)
  ORDER BY e.mp ASC, e.isopen DESC, e.rscore DESC NULLS LAST
  LIMIT _limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.track_customer_event(
  _customer_phone text, _event_type text,
  _menu_item_id uuid DEFAULT NULL, _restaurant_id uuid DEFAULT NULL,
  _category text DEFAULT NULL, _cuisine text DEFAULT NULL,
  _dwell_seconds int DEFAULT 0, _metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE h int := EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int;
BEGIN
  IF _customer_phone IS NULL OR _customer_phone = '' THEN RETURN; END IF;
  INSERT INTO customer_behavior_events(customer_phone, event_type, menu_item_id, restaurant_id, category, cuisine, hour_of_day, metadata)
  VALUES (_customer_phone, _event_type, _menu_item_id, _restaurant_id, _category, _cuisine, h, _metadata);
  INSERT INTO customer_preferences(customer_phone, dwell_seconds, peak_hour, updated_at)
  VALUES (_customer_phone, GREATEST(_dwell_seconds, 0), h, now())
  ON CONFLICT (customer_phone) DO UPDATE
    SET dwell_seconds = customer_preferences.dwell_seconds + GREATEST(_dwell_seconds, 0),
        updated_at = now();
  IF _event_type = 'skip' AND _menu_item_id IS NOT NULL THEN
    UPDATE customer_preferences
      SET skipped_items = array(SELECT DISTINCT unnest(skipped_items || ARRAY[_menu_item_id]))
      WHERE customer_phone = _customer_phone;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_personalized_recommendations(
  _customer_phone text, _limit int DEFAULT 12
)
RETURNS TABLE(
  menu_item_id uuid, restaurant_id uuid, item_name text, restaurant_name text,
  price numeric, image text, score numeric, reason text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH my_items AS (
    SELECT DISTINCT (i.value->>'menu_item_id')::uuid AS mid
    FROM online_orders o
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) i
    WHERE o.customer_phone = _customer_phone AND o.status = 'delivered'
      AND (i.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
  ),
  similar_customers AS (
    SELECT DISTINCT o2.customer_phone
    FROM online_orders o2
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o2.items, '[]'::jsonb)) i2
    WHERE o2.status = 'delivered' AND o2.customer_phone <> _customer_phone
      AND (i2.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
      AND (i2.value->>'menu_item_id')::uuid IN (SELECT mid FROM my_items)
    LIMIT 200
  ),
  candidate_items AS (
    SELECT (i.value->>'menu_item_id')::uuid AS mid, COUNT(*) AS hits
    FROM online_orders o3
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o3.items, '[]'::jsonb)) i
    WHERE o3.customer_phone IN (SELECT customer_phone FROM similar_customers)
      AND o3.status = 'delivered'
      AND (i.value->>'menu_item_id') ~ '^[0-9a-f-]{36}$'
      AND (i.value->>'menu_item_id')::uuid NOT IN (SELECT mid FROM my_items)
    GROUP BY 1 ORDER BY hits DESC LIMIT _limit * 3
  )
  SELECT m.id, m.restaurant_id, m.name, r.name,
    COALESCE(m.online_price, m.price)::numeric,
    COALESCE(m.online_image, m.image),
    ci.hits::numeric, 'People like you also ordered'::text
  FROM candidate_items ci
  JOIN menu_items m ON m.id = ci.mid
  JOIN restaurants r ON r.id = m.restaurant_id
  WHERE m.is_available = true AND NOT m.auto_hidden
    AND r.online_enabled = true AND r.is_suspended = false
    AND m.id NOT IN (SELECT unnest(COALESCE((SELECT skipped_items FROM customer_preferences WHERE customer_phone = _customer_phone), '{}'::uuid[])))
  ORDER BY ci.hits DESC LIMIT _limit;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_homepage_for_customer(
  _customer_phone text, _limit int DEFAULT 16
)
RETURNS TABLE(
  menu_item_id uuid, restaurant_id uuid, item_name text, restaurant_name text,
  price numeric, image text, badge text, reason text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  prefs RECORD;
  hr int := EXTRACT(HOUR FROM (now() AT TIME ZONE 'Asia/Dhaka'))::int;
  meal text;
BEGIN
  SELECT * INTO prefs FROM customer_preferences WHERE customer_phone = _customer_phone;
  meal := CASE
    WHEN hr BETWEEN 6 AND 10 THEN 'breakfast'
    WHEN hr BETWEEN 11 AND 15 THEN 'lunch'
    WHEN hr BETWEEN 18 AND 22 THEN 'dinner'
    ELSE 'snacks'
  END;
  RETURN QUERY
  SELECT m.id, m.restaurant_id, m.name, r.name,
    COALESCE(m.online_price, m.price)::numeric,
    COALESCE(m.online_image, m.image),
    CASE
      WHEN m.order_count_total >= 100 THEN '🔥 Popular'
      WHEN m.order_count_30d >= 20 THEN '📈 Trending'
      WHEN prefs.favorite_categories IS NOT NULL AND prefs.favorite_categories @> ARRAY[m.category] THEN '⭐ For You'
      ELSE NULL
    END,
    CASE
      WHEN prefs.favorite_categories IS NOT NULL AND prefs.favorite_categories @> ARRAY[m.category] THEN 'Based on your past orders'
      WHEN m.order_count_total >= 100 THEN 'Popular right now'
      ELSE 'Try this'
    END
  FROM menu_items m
  JOIN restaurants r ON r.id = m.restaurant_id
  WHERE m.is_available = true AND NOT m.auto_hidden AND m.is_online_enabled = true
    AND r.online_enabled = true AND r.is_suspended = false
    AND (meal::meal_period = ANY(m.meal_periods) OR m.meal_periods = '{}' OR m.meal_periods IS NULL)
    AND (prefs.skipped_items IS NULL OR m.id <> ALL(prefs.skipped_items))
  ORDER BY
    CASE WHEN prefs.favorite_categories IS NOT NULL AND prefs.favorite_categories @> ARRAY[m.category] THEN 0 ELSE 1 END,
    m.order_count_30d DESC, m.order_count_total DESC
  LIMIT _limit;
END;
$$;
