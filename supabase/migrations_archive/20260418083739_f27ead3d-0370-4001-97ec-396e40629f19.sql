-- Add custom_domain to restaurants for per-restaurant white-label URLs
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS custom_domain TEXT UNIQUE;

CREATE INDEX IF NOT EXISTS idx_restaurants_custom_domain ON public.restaurants (custom_domain) WHERE custom_domain IS NOT NULL;

-- Normalize on save: lowercase + strip protocol/path/trailing slash
CREATE OR REPLACE FUNCTION public.normalize_custom_domain()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.custom_domain IS NOT NULL THEN
    NEW.custom_domain := lower(trim(NEW.custom_domain));
    NEW.custom_domain := regexp_replace(NEW.custom_domain, '^https?://', '');
    NEW.custom_domain := regexp_replace(NEW.custom_domain, '/.*$', '');
    NEW.custom_domain := regexp_replace(NEW.custom_domain, '^www\.', '');
    IF NEW.custom_domain = '' THEN NEW.custom_domain := NULL; END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_custom_domain ON public.restaurants;
CREATE TRIGGER trg_normalize_custom_domain
  BEFORE INSERT OR UPDATE OF custom_domain ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.normalize_custom_domain();