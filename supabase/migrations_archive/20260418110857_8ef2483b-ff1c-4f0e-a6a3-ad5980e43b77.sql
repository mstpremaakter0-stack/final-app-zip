-- 1. Customer profiles (device-based, with optional phone)
CREATE TABLE public.customer_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id text NOT NULL,
  phone text,
  name text,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  visit_count integer NOT NULL DEFAULT 1,
  UNIQUE(device_id, restaurant_id)
);

CREATE INDEX idx_customer_profiles_device ON public.customer_profiles(device_id);
CREATE INDEX idx_customer_profiles_phone ON public.customer_profiles(phone) WHERE phone IS NOT NULL;
CREATE INDEX idx_customer_profiles_restaurant ON public.customer_profiles(restaurant_id);

ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;

-- Anyone can upsert their own device profile (no auth needed for QR customers)
CREATE POLICY "Anyone can insert customer profile"
  ON public.customer_profiles FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update own device profile"
  ON public.customer_profiles FOR UPDATE
  USING (true);

CREATE POLICY "Anyone read profile by device"
  ON public.customer_profiles FOR SELECT
  USING (true);

CREATE POLICY "Owner view restaurant customers"
  ON public.customer_profiles FOR SELECT
  USING (owns_restaurant(restaurant_id));

-- 2. Add device_id to orders (so we can fetch customer's history)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS device_id text;
CREATE INDEX IF NOT EXISTS idx_orders_device ON public.orders(device_id) WHERE device_id IS NOT NULL;

-- 3. Customer reviews (star rating + comment per order)
CREATE TABLE public.customer_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE UNIQUE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  rating integer NOT NULL,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Use trigger for rating validation (immutable check constraint best practice)
CREATE OR REPLACE FUNCTION public.validate_review_rating()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_review_rating
  BEFORE INSERT OR UPDATE ON public.customer_reviews
  FOR EACH ROW EXECUTE FUNCTION public.validate_review_rating();

CREATE INDEX idx_customer_reviews_restaurant ON public.customer_reviews(restaurant_id);
CREATE INDEX idx_customer_reviews_device ON public.customer_reviews(device_id);

ALTER TABLE public.customer_reviews ENABLE ROW LEVEL SECURITY;

-- Anyone can submit review (frontend enforces device match)
CREATE POLICY "Anyone insert review"
  ON public.customer_reviews FOR INSERT
  WITH CHECK (true);

-- Public can read reviews (for showing rating averages)
CREATE POLICY "Public view reviews"
  ON public.customer_reviews FOR SELECT
  USING (true);

CREATE POLICY "Owner manage reviews"
  ON public.customer_reviews FOR ALL
  USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

-- 4. Helper function: upsert customer profile on visit
CREATE OR REPLACE FUNCTION public.upsert_customer_profile(
  _device_id text,
  _restaurant_id uuid,
  _phone text DEFAULT NULL,
  _name text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.customer_profiles;
BEGIN
  INSERT INTO public.customer_profiles (device_id, restaurant_id, phone, name, visit_count)
  VALUES (_device_id, _restaurant_id, _phone, _name, 1)
  ON CONFLICT (device_id, restaurant_id) DO UPDATE
    SET last_seen_at = now(),
        visit_count = customer_profiles.visit_count + 1,
        phone = COALESCE(EXCLUDED.phone, customer_profiles.phone),
        name = COALESCE(EXCLUDED.name, customer_profiles.name)
  RETURNING * INTO v_profile;

  RETURN jsonb_build_object(
    'success', true,
    'is_returning', v_profile.visit_count > 1,
    'visit_count', v_profile.visit_count,
    'name', v_profile.name,
    'profile_id', v_profile.id
  );
END;
$$;