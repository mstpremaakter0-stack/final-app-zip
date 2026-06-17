
-- 1) Add columns (default true so we can backfill safely; flip default to false after backfill)
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS is_approved boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid;

-- 2) Backfill existing rows as approved
UPDATE public.restaurants SET approved_at = COALESCE(approved_at, created_at) WHERE is_approved = true AND approved_at IS NULL;

-- 3) Flip default for NEW signups → must be approved
ALTER TABLE public.restaurants ALTER COLUMN is_approved SET DEFAULT false;

-- 4) Audit trigger for approval changes
CREATE OR REPLACE FUNCTION public.log_restaurant_approval_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_approved IS DISTINCT FROM OLD.is_approved AND auth.uid() IS NOT NULL THEN
    INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
    VALUES (
      auth.uid(),
      CASE WHEN NEW.is_approved THEN 'restaurant_approved' ELSE 'restaurant_unapproved' END,
      'restaurant',
      NEW.id,
      jsonb_build_object('name', NEW.name, 'slug', NEW.slug)
    );
    -- Stamp approval metadata
    NEW.approved_at := CASE WHEN NEW.is_approved THEN now() ELSE NULL END;
    NEW.approved_by := CASE WHEN NEW.is_approved THEN auth.uid() ELSE NULL END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_restaurant_approval ON public.restaurants;
CREATE TRIGGER trg_log_restaurant_approval
BEFORE UPDATE ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.log_restaurant_approval_change();
