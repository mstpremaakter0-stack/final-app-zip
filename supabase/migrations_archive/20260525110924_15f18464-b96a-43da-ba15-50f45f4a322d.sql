CREATE OR REPLACE FUNCTION public.owner_has_rider_assigned(_rider_id uuid, _owner uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM online_orders o
    JOIN restaurants r ON r.id = o.restaurant_id
    WHERE o.rider_id = _rider_id
      AND r.owner_id = _owner
      AND (
        o.status::text NOT IN ('delivered', 'cancelled', 'refunded', 'rejected', 'failed')
        OR o.created_at > now() - interval '7 days'
      )
  );
$function$;