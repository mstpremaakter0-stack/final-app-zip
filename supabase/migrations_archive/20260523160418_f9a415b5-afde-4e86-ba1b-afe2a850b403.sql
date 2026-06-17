
-- 1) Extensions
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2) Columns
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS dietary_tags text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS ingredients  text[] NOT NULL DEFAULT ARRAY[]::text[];

-- 3) Trigram indexes for fuzzy + ILIKE search
CREATE INDEX IF NOT EXISTS idx_menu_items_name_trgm
  ON public.menu_items USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_menu_items_desc_trgm
  ON public.menu_items USING gin (lower(coalesce(description,'')) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_restaurants_name_trgm
  ON public.restaurants USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_menu_items_dietary
  ON public.menu_items USING gin (dietary_tags);
CREATE INDEX IF NOT EXISTS idx_menu_items_ingredients
  ON public.menu_items USING gin (ingredients);

-- 4) Upgrade smart_search_menu (drop + recreate to change signature)
DROP FUNCTION IF EXISTS public.smart_search_menu(text, integer, numeric, numeric, numeric, numeric, numeric, numeric, integer);

CREATE OR REPLACE FUNCTION public.smart_search_menu(
  _q text,
  _max_delivery_minutes integer DEFAULT NULL,
  _min_rating numeric DEFAULT NULL,
  _min_price numeric DEFAULT NULL,
  _max_price numeric DEFAULT NULL,
  _customer_lat numeric DEFAULT NULL,
  _customer_lng numeric DEFAULT NULL,
  _max_distance_km numeric DEFAULT NULL,
  _cuisines text[] DEFAULT NULL,
  _dietary text[] DEFAULT NULL,
  _ingredient text DEFAULT NULL,
  _sort text DEFAULT 'relevance',
  _limit integer DEFAULT 30
)
RETURNS TABLE (
  menu_item_id uuid,
  restaurant_id uuid,
  slug text,
  item_name text,
  restaurant_name text,
  category text,
  price numeric,
  image text,
  rating numeric,
  avg_delivery_minutes numeric,
  distance_km numeric,
  match_priority integer,
  match_reason text,
  is_open boolean,
  dietary_tags text[],
  similarity_score real
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  q text := lower(trim(coalesce(_q, '')));
  ing text := lower(trim(coalesce(_ingredient, '')));
BEGIN
  RETURN QUERY
  WITH base AS (
    SELECT
      m.id  AS mid,
      m.restaurant_id AS rid,
      r.slug AS rslug,
      m.name AS iname,
      r.name AS rname,
      m.category AS cat,
      COALESCE(m.online_price, m.price) AS pr,
      COALESCE(m.online_image, m.image) AS img,
      r.latitude AS lat,
      r.longitude AS lng,
      m.dietary_tags AS dtags,
      m.ingredients AS ingr,
      COALESCE(m.description,'') AS descr,
      -- fuzzy similarity (0..1)
      GREATEST(
        CASE WHEN q='' THEN 0 ELSE similarity(lower(m.name), q) END,
        CASE WHEN q='' THEN 0 ELSE similarity(lower(r.name), q) * 0.7 END,
        CASE WHEN q='' THEN 0 ELSE similarity(lower(m.category), q) * 0.5 END
      ) AS sim,
      CASE
        WHEN q <> '' AND lower(m.name) = q THEN 1
        WHEN q <> '' AND lower(m.name) LIKE q || '%' THEN 2
        WHEN q <> '' AND lower(m.name) LIKE '%' || q || '%' THEN 3
        WHEN q <> '' AND lower(r.name) LIKE '%' || q || '%' THEN 4
        WHEN q <> '' AND lower(m.category) LIKE '%' || q || '%' THEN 5
        WHEN ing <> '' THEN 6
        ELSE 7
      END AS mp,
      CASE
        WHEN q <> '' AND lower(m.name) = q THEN 'Exact match'
        WHEN q <> '' AND lower(m.name) LIKE q || '%' THEN 'Starts with'
        WHEN q <> '' AND lower(m.name) LIKE '%' || q || '%' THEN 'Name match'
        WHEN q <> '' AND lower(r.name) LIKE '%' || q || '%' THEN 'Restaurant'
        WHEN q <> '' AND lower(m.category) LIKE '%' || q || '%' THEN 'Category'
        WHEN ing <> '' THEN 'Ingredient'
        ELSE 'Recommended'
      END AS reason
    FROM public.menu_items m
    JOIN public.restaurants r ON r.id = m.restaurant_id
    WHERE m.is_available = true
      AND COALESCE(m.is_online_enabled, false) = true
      AND (
        q = '' OR
        lower(m.name) % q OR
        lower(m.name) ILIKE '%' || q || '%' OR
        lower(r.name) ILIKE '%' || q || '%' OR
        lower(m.category) ILIKE '%' || q || '%' OR
        lower(COALESCE(m.description,'')) ILIKE '%' || q || '%'
      )
      AND (_min_price IS NULL OR COALESCE(m.online_price, m.price) >= _min_price)
      AND (_max_price IS NULL OR COALESCE(m.online_price, m.price) <= _max_price)
      AND (_cuisines IS NULL OR array_length(_cuisines,1) IS NULL OR lower(m.category) = ANY(SELECT lower(unnest(_cuisines))))
      AND (_dietary  IS NULL OR array_length(_dietary,1)  IS NULL OR m.dietary_tags && _dietary)
      AND (
        ing = '' OR
        EXISTS (SELECT 1 FROM unnest(m.ingredients) ig WHERE lower(ig) ILIKE '%' || ing || '%')
        OR lower(COALESCE(m.description,'')) ILIKE '%' || ing || '%'
      )
  ),
  with_metrics AS (
    SELECT b.*,
      COALESCE((
        SELECT AVG(orv.rating)::numeric
        FROM public.online_order_reviews orv
        WHERE orv.restaurant_id = b.rid
      ), 0)::numeric AS rtg,
      COALESCE((
        SELECT AVG(EXTRACT(EPOCH FROM (oo.delivered_at - oo.created_at))/60)::numeric
        FROM public.online_orders oo
        WHERE oo.restaurant_id = b.rid
          AND oo.delivered_at IS NOT NULL
          AND oo.created_at > now() - interval '30 days'
      ), 30)::numeric AS adm,
      CASE
        WHEN b.lat IS NULL OR b.lng IS NULL OR _customer_lat IS NULL OR _customer_lng IS NULL THEN NULL
        ELSE (
          6371 * acos(
            LEAST(1.0, GREATEST(-1.0,
              cos(radians(_customer_lat)) * cos(radians(b.lat)) *
              cos(radians(b.lng) - radians(_customer_lng)) +
              sin(radians(_customer_lat)) * sin(radians(b.lat))
            ))
          )
        )::numeric
      END AS dist
    FROM base b
  )
  SELECT
    mid, rid, rslug, iname, rname, cat, pr, img,
    ROUND(rtg, 2) AS rating,
    ROUND(adm, 0) AS avg_delivery_minutes,
    CASE WHEN dist IS NULL THEN NULL ELSE ROUND(dist::numeric, 2) END AS distance_km,
    mp AS match_priority,
    reason AS match_reason,
    true AS is_open,
    dtags AS dietary_tags,
    sim AS similarity_score
  FROM with_metrics
  WHERE (_min_rating IS NULL OR rtg >= _min_rating)
    AND (_max_delivery_minutes IS NULL OR adm <= _max_delivery_minutes)
    AND (_max_distance_km IS NULL OR dist IS NULL OR dist <= _max_distance_km)
  ORDER BY
    CASE WHEN _sort = 'price_asc'    THEN pr END ASC NULLS LAST,
    CASE WHEN _sort = 'price_desc'   THEN pr END DESC NULLS LAST,
    CASE WHEN _sort = 'rating'       THEN rtg END DESC NULLS LAST,
    CASE WHEN _sort = 'delivery'     THEN adm END ASC NULLS LAST,
    CASE WHEN _sort = 'distance'     THEN dist END ASC NULLS LAST,
    CASE WHEN _sort = 'relevance' OR _sort IS NULL THEN mp END ASC,
    CASE WHEN _sort = 'relevance' OR _sort IS NULL THEN sim END DESC,
    rtg DESC
  LIMIT GREATEST(1, COALESCE(_limit, 30));
END;
$$;

GRANT EXECUTE ON FUNCTION public.smart_search_menu(text,integer,numeric,numeric,numeric,numeric,numeric,numeric,text[],text[],text,text,integer)
  TO anon, authenticated;

-- 5) popular_searches: top recent search queries
CREATE OR REPLACE FUNCTION public.popular_searches(_limit integer DEFAULT 8)
RETURNS TABLE(query text, hits bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT lower(trim(metadata->>'query')) AS query, COUNT(*)::bigint AS hits
  FROM public.customer_behavior_events
  WHERE event_type = 'search'
    AND created_at > now() - interval '7 days'
    AND COALESCE(metadata->>'query','') <> ''
    AND length(trim(metadata->>'query')) >= 2
  GROUP BY lower(trim(metadata->>'query'))
  ORDER BY hits DESC
  LIMIT GREATEST(1, COALESCE(_limit, 8));
$$;
GRANT EXECUTE ON FUNCTION public.popular_searches(integer) TO anon, authenticated;

-- 6) trending_items: most-ordered items in last 7 days
CREATE OR REPLACE FUNCTION public.trending_items(_limit integer DEFAULT 10)
RETURNS TABLE(
  menu_item_id uuid,
  item_name text,
  restaurant_id uuid,
  restaurant_name text,
  slug text,
  price numeric,
  image text,
  order_count bigint
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH ord AS (
    SELECT (it->>'menu_item_id')::uuid AS mid, SUM(COALESCE((it->>'qty')::int, 1))::bigint AS qty
    FROM public.online_orders o
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items,'[]'::jsonb)) AS it
    WHERE o.status <> 'cancelled'
      AND o.created_at > now() - interval '7 days'
      AND it ? 'menu_item_id'
    GROUP BY (it->>'menu_item_id')::uuid
  )
  SELECT m.id, m.name, m.restaurant_id, r.name, r.slug,
         COALESCE(m.online_price, m.price), COALESCE(m.online_image, m.image),
         ord.qty
  FROM ord
  JOIN public.menu_items m ON m.id = ord.mid
  JOIN public.restaurants r ON r.id = m.restaurant_id
  WHERE m.is_available = true
  ORDER BY ord.qty DESC
  LIMIT GREATEST(1, COALESCE(_limit, 10));
$$;
GRANT EXECUTE ON FUNCTION public.trending_items(integer) TO anon, authenticated;
