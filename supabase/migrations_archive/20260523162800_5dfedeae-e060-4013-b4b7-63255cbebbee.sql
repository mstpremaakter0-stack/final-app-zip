CREATE OR REPLACE FUNCTION public.smart_search_menu(_q text, _max_delivery_minutes integer DEFAULT NULL::integer, _min_rating numeric DEFAULT NULL::numeric, _min_price numeric DEFAULT NULL::numeric, _max_price numeric DEFAULT NULL::numeric, _customer_lat numeric DEFAULT NULL::numeric, _customer_lng numeric DEFAULT NULL::numeric, _max_distance_km numeric DEFAULT NULL::numeric, _cuisines text[] DEFAULT NULL::text[], _dietary text[] DEFAULT NULL::text[], _ingredient text DEFAULT NULL::text, _sort text DEFAULT 'relevance'::text, _limit integer DEFAULT 30)
 RETURNS TABLE(menu_item_id uuid, restaurant_id uuid, slug text, item_name text, restaurant_name text, category text, price numeric, image text, rating numeric, avg_delivery_minutes numeric, distance_km numeric, match_priority integer, match_reason text, is_open boolean, dietary_tags text[], similarity_score double precision)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  q text := lower(trim(coalesce(_q, '')));
  ing text := lower(trim(coalesce(_ingredient, '')));
BEGIN
  RETURN QUERY
  WITH base AS (
    SELECT
      m.id AS mid, m.restaurant_id AS rid, r.slug AS rslug,
      m.name AS iname, r.name AS rname, m.category AS cat,
      COALESCE(m.online_price, m.price) AS pr,
      COALESCE(m.online_image, m.image) AS img,
      r.latitude AS lat, r.longitude AS lng,
      m.dietary_tags AS dtags,
      m.ingredients AS ingr,
      GREATEST(
        CASE WHEN q='' THEN 0 ELSE similarity(lower(m.name), q) END,
        CASE WHEN q='' THEN 0 ELSE similarity(lower(r.name), q) * 0.7 END,
        CASE WHEN q='' THEN 0 ELSE similarity(lower(m.category), q) * 0.5 END
      )::double precision AS sim,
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
      AND COALESCE(r.online_enabled, false) = true
      AND (
        q = '' OR lower(m.name) % q OR
        lower(m.name) ILIKE '%' || q || '%' OR
        lower(r.name) ILIKE '%' || q || '%' OR
        lower(m.category) ILIKE '%' || q || '%' OR
        lower(COALESCE(m.description,'')) ILIKE '%' || q || '%'
      )
      AND (_min_price IS NULL OR COALESCE(m.online_price, m.price) >= _min_price)
      AND (_max_price IS NULL OR COALESCE(m.online_price, m.price) <= _max_price)
      AND (_cuisines IS NULL OR array_length(_cuisines,1) IS NULL OR lower(m.category) = ANY(SELECT lower(unnest(_cuisines))))
      AND (_dietary IS NULL OR array_length(_dietary,1) IS NULL OR m.dietary_tags && _dietary)
      AND (
        ing = '' OR
        EXISTS (SELECT 1 FROM unnest(m.ingredients) ig WHERE lower(ig) ILIKE '%' || ing || '%')
        OR lower(COALESCE(m.description,'')) ILIKE '%' || ing || '%'
      )
  ),
  with_metrics AS (
    SELECT b.*,
      COALESCE((
        SELECT AVG(orv.rating)::numeric FROM public.online_order_reviews orv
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
        ELSE (6371 * acos(LEAST(1.0, GREATEST(-1.0,
          cos(radians(_customer_lat)) * cos(radians(b.lat)) *
          cos(radians(b.lng) - radians(_customer_lng)) +
          sin(radians(_customer_lat)) * sin(radians(b.lat))
        ))))::numeric
      END AS dist
    FROM base b
  )
  SELECT mid, rid, rslug, iname, rname, cat, pr, img,
    ROUND(rtg, 2) AS rating,
    ROUND(adm, 0) AS avg_delivery_minutes,
    CASE WHEN dist IS NULL THEN NULL ELSE ROUND(dist::numeric, 2) END AS distance_km,
    mp AS match_priority, reason AS match_reason, true AS is_open,
    dtags AS dietary_tags, sim AS similarity_score
  FROM with_metrics
  WHERE (_min_rating IS NULL OR rtg >= _min_rating)
    AND (_max_delivery_minutes IS NULL OR adm <= _max_delivery_minutes)
    AND (_max_distance_km IS NULL OR dist IS NULL OR dist <= _max_distance_km)
  ORDER BY
    CASE WHEN _sort = 'price_asc' THEN pr END ASC NULLS LAST,
    CASE WHEN _sort = 'price_desc' THEN pr END DESC NULLS LAST,
    CASE WHEN _sort = 'rating' THEN rtg END DESC NULLS LAST,
    CASE WHEN _sort = 'delivery' THEN adm END ASC NULLS LAST,
    CASE WHEN _sort = 'distance' THEN dist END ASC NULLS LAST,
    CASE WHEN _sort = 'relevance' OR _sort IS NULL THEN mp END ASC,
    CASE WHEN _sort = 'relevance' OR _sort IS NULL THEN sim END DESC,
    rtg DESC
  LIMIT GREATEST(1, COALESCE(_limit, 30));
END;
$function$;