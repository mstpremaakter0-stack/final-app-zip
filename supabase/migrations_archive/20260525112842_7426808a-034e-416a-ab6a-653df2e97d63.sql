
CREATE OR REPLACE FUNCTION public.admin_platform_totals()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role)) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN jsonb_build_object(
    'orders',       (SELECT count(*) FROM orders),
    'revenue',      COALESCE((SELECT sum(total) FROM orders), 0),
    'platform_fee', COALESCE((SELECT sum(platform_fee) FROM orders), 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_platform_totals() TO authenticated;
