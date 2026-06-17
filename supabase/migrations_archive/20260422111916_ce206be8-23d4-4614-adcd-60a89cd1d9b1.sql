
CREATE OR REPLACE FUNCTION public.get_restaurant_payment_info(_slug text)
RETURNS TABLE (
  id uuid,
  bkash_number text,
  nagad_number text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.bkash_number, r.nagad_number
  FROM public.restaurants r
  WHERE r.slug = _slug
    AND r.is_approved = true
    AND r.is_suspended = false
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_restaurant_payment_info(text) TO anon, authenticated;
