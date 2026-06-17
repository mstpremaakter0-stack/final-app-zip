
-- Link online orders to logged-in customer accounts so order history survives
-- across devices / localStorage clears.

ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS user_id uuid;

CREATE INDEX IF NOT EXISTS idx_online_orders_user_created
  ON public.online_orders (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

-- Backfill existing orders: match by customer_phone against customer_user_profiles
UPDATE public.online_orders o
SET user_id = p.user_id
FROM public.customer_user_profiles p
WHERE o.user_id IS NULL
  AND p.phone IS NOT NULL
  AND regexp_replace(p.phone, '\D', '', 'g') = regexp_replace(o.customer_phone, '\D', '', 'g')
  AND regexp_replace(p.phone, '\D', '', 'g') <> '';

-- Trigger: auto-link new orders to a customer account if the auth user is signed in
-- OR if the phone matches a known customer profile.
CREATE OR REPLACE FUNCTION public.online_orders_autolink_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Prefer the authenticated user placing the order
  BEGIN
    v_uid := auth.uid();
  EXCEPTION WHEN OTHERS THEN
    v_uid := NULL;
  END;

  IF v_uid IS NOT NULL THEN
    -- Only assign if this auth user is actually a customer (has a profile)
    IF EXISTS (SELECT 1 FROM public.customer_user_profiles p WHERE p.user_id = v_uid) THEN
      NEW.user_id := v_uid;
      RETURN NEW;
    END IF;
  END IF;

  -- Fallback: match by phone
  IF NEW.customer_phone IS NOT NULL THEN
    SELECT p.user_id INTO v_uid
    FROM public.customer_user_profiles p
    WHERE regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') =
          regexp_replace(NEW.customer_phone, '\D', '', 'g')
      AND coalesce(p.phone, '') <> ''
    LIMIT 1;
    IF v_uid IS NOT NULL THEN
      NEW.user_id := v_uid;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_online_orders_autolink_user ON public.online_orders;
CREATE TRIGGER trg_online_orders_autolink_user
BEFORE INSERT ON public.online_orders
FOR EACH ROW
EXECUTE FUNCTION public.online_orders_autolink_user();

-- When a customer updates their phone in profile, link any historical orders
-- placed with that phone to their account.
CREATE OR REPLACE FUNCTION public.customer_profile_backfill_orders()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.phone IS NOT NULL AND coalesce(NEW.phone, '') <> '' THEN
    UPDATE public.online_orders o
    SET user_id = NEW.user_id
    WHERE o.user_id IS NULL
      AND regexp_replace(o.customer_phone, '\D', '', 'g') =
          regexp_replace(NEW.phone, '\D', '', 'g');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_customer_profile_backfill_orders ON public.customer_user_profiles;
CREATE TRIGGER trg_customer_profile_backfill_orders
AFTER INSERT OR UPDATE OF phone ON public.customer_user_profiles
FOR EACH ROW
EXECUTE FUNCTION public.customer_profile_backfill_orders();

-- Allow a signed-in customer to see all orders linked to their account
DROP POLICY IF EXISTS "Customer sees own online orders" ON public.online_orders;
CREATE POLICY "Customer sees own online orders"
ON public.online_orders
FOR SELECT
USING (user_id IS NOT NULL AND user_id = auth.uid());
