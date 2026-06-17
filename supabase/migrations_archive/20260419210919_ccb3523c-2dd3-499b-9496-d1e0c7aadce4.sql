-- Phase 3: Branding, order policies, legal text, restaurant suspension

-- 1) Extend platform_settings
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS min_order_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_cancel_window_minutes integer NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS refund_policy_text text DEFAULT 'অর্ডার তৈরি শুরু হওয়ার আগেই বাতিল করলে সম্পূর্ণ রিফান্ড পাওয়া যাবে।',
  ADD COLUMN IF NOT EXISTS terms_text text DEFAULT 'এই অ্যাপ ব্যবহার করে আপনি আমাদের শর্তাবলী মেনে নিচ্ছেন।',
  ADD COLUMN IF NOT EXISTS support_phone text,
  ADD COLUMN IF NOT EXISTS support_email text;

-- 2) Suspension columns on restaurants
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_by uuid,
  ADD COLUMN IF NOT EXISTS suspension_reason text;

-- 3) Audit trigger for suspension changes
CREATE OR REPLACE FUNCTION public.log_restaurant_suspension()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.is_suspended IS DISTINCT FROM NEW.is_suspended) THEN
    IF NEW.is_suspended AND OLD.is_suspended = false THEN
      NEW.suspended_at = now();
      NEW.suspended_by = COALESCE(auth.uid(), NEW.suspended_by);
    END IF;
    INSERT INTO public.admin_actions (admin_user_id, action, target_type, target_id, metadata)
    VALUES (
      COALESCE(auth.uid(), NEW.suspended_by, '00000000-0000-0000-0000-000000000000'::uuid),
      CASE WHEN NEW.is_suspended THEN 'restaurant_suspended' ELSE 'restaurant_unsuspended' END,
      'restaurant',
      NEW.id,
      jsonb_build_object('name', NEW.name, 'slug', NEW.slug, 'reason', NEW.suspension_reason)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_restaurant_suspension ON public.restaurants;
CREATE TRIGGER trg_log_restaurant_suspension
  BEFORE UPDATE ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.log_restaurant_suspension();

-- 4) Refresh restaurants_public view (keep parity with existing columns + add is_suspended)
DROP VIEW IF EXISTS public.restaurants_public;
CREATE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, slug, primary_color, logo_url, banner_url, tagline,
  custom_domain, fb_pixel_id, ga_measurement_id, gtm_container_id,
  is_approved, is_suspended
FROM public.restaurants;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;