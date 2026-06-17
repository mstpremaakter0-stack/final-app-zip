-- 1. Engagement settings (singleton)
CREATE TABLE IF NOT EXISTS public.platform_engagement_settings (
  id integer PRIMARY KEY DEFAULT 1,
  referral_enabled boolean NOT NULL DEFAULT true,
  referral_referrer_bonus integer NOT NULL DEFAULT 100,
  referral_referee_bonus integer NOT NULL DEFAULT 50,
  referral_min_order numeric NOT NULL DEFAULT 200,
  referral_label text NOT NULL DEFAULT 'বন্ধু আমন্ত্রণ',
  referral_description text NOT NULL DEFAULT 'বন্ধুকে invite করে cashback পান',
  donation_enabled boolean NOT NULL DEFAULT true,
  donation_quick_amounts jsonb NOT NULL DEFAULT '[50,100,200,500]'::jsonb,
  donation_label text NOT NULL DEFAULT 'দান করুন',
  donation_description text NOT NULL DEFAULT 'ক্ষুধার্ত মানুষের জন্য সাহায্য',
  donation_bkash_number text NOT NULL DEFAULT '01700000000',
  green_enabled boolean NOT NULL DEFAULT true,
  green_points_per_skip integer NOT NULL DEFAULT 5,
  green_label text NOT NULL DEFAULT 'গ্রিন অ্যাকাউন্ট',
  green_description text NOT NULL DEFAULT 'পরিবেশ বাঁচান, পয়েন্ট পান',
  member_offers_enabled boolean NOT NULL DEFAULT true,
  member_offers_label text NOT NULL DEFAULT 'মেম্বার অফার',
  member_offers_description text NOT NULL DEFAULT 'মেম্বারদের জন্য বিশেষ অফার',
  registration_enabled boolean NOT NULL DEFAULT true,
  registration_label text NOT NULL DEFAULT 'রেস্টুরেন্ট রেজিস্টার',
  registration_description text NOT NULL DEFAULT 'আপনার রেস্টুরেন্ট লিস্ট করুন',
  rider_enabled boolean NOT NULL DEFAULT true,
  rider_label text NOT NULL DEFAULT 'রাইডার নিয়োগ',
  rider_description text NOT NULL DEFAULT 'আমাদের সাথে ডেলিভারি করুন',
  partner_enabled boolean NOT NULL DEFAULT true,
  partner_label text NOT NULL DEFAULT 'পার্টনার হোন',
  partner_description text NOT NULL DEFAULT 'ব্যবসায়িক অংশীদারিত্ব',
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.platform_engagement_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.platform_engagement_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "engagement public read" ON public.platform_engagement_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "engagement admin update" ON public.platform_engagement_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 2. Referral codes
CREATE TABLE IF NOT EXISTS public.referral_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text UNIQUE NOT NULL,
  code text UNIQUE NOT NULL,
  uses_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.referral_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "refcode public read" ON public.referral_codes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "refcode public insert" ON public.referral_codes FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "refcode admin all" ON public.referral_codes FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 3. Referrals
CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_phone text NOT NULL,
  referee_phone text NOT NULL,
  code text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  reward_issued_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referee_phone)
);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ref public read" ON public.referrals FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "ref public insert" ON public.referrals FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "ref admin all" ON public.referrals FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 4. Restaurant applications
CREATE TABLE IF NOT EXISTS public.restaurant_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_name text NOT NULL,
  phone text NOT NULL,
  email text,
  restaurant_name text NOT NULL,
  address text NOT NULL,
  cuisine_type text,
  doc_urls jsonb DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.restaurant_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rapp public insert" ON public.restaurant_applications FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "rapp admin select" ON public.restaurant_applications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "rapp admin update" ON public.restaurant_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "rapp admin delete" ON public.restaurant_applications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));

-- 5. Rider applications
CREATE TABLE IF NOT EXISTS public.rider_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  nid_number text,
  license_number text,
  vehicle_type text,
  area text,
  id_card_url text,
  license_url text,
  status text NOT NULL DEFAULT 'pending',
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.rider_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ridr public insert" ON public.rider_applications FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "ridr admin select" ON public.rider_applications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "ridr admin update" ON public.rider_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "ridr admin delete" ON public.rider_applications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));

-- 6. Partner applications
CREATE TABLE IF NOT EXISTS public.partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  email text,
  company text,
  partnership_type text NOT NULL DEFAULT 'investor',
  message text,
  status text NOT NULL DEFAULT 'pending',
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partner_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "papp public insert" ON public.partner_applications FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "papp admin select" ON public.partner_applications FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "papp admin update" ON public.partner_applications FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "papp admin delete" ON public.partner_applications FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));

-- 7. Donations
CREATE TABLE IF NOT EXISTS public.donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_name text,
  phone text,
  amount numeric NOT NULL,
  payment_method text NOT NULL DEFAULT 'bkash',
  trx_id text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "don public insert" ON public.donations FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "don admin select" ON public.donations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "don admin update" ON public.donations FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "don admin delete" ON public.donations FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));

-- 8. Green actions
CREATE TABLE IF NOT EXISTS public.green_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  order_id text,
  action_type text NOT NULL,
  points_awarded integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.green_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "green public read" ON public.green_actions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "green public insert" ON public.green_actions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "green admin all" ON public.green_actions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 9. Member offers
CREATE TABLE IF NOT EXISTS public.member_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  discount_percent numeric NOT NULL DEFAULT 0,
  min_order numeric NOT NULL DEFAULT 0,
  valid_from timestamptz,
  valid_until timestamptz,
  active boolean NOT NULL DEFAULT true,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.member_offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "moffer public read active" ON public.member_offers FOR SELECT TO anon, authenticated USING (active = true);
CREATE POLICY "moffer admin all" ON public.member_offers FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- 10. Storage bucket for application docs (private)
INSERT INTO storage.buckets (id, name, public) VALUES ('applications-docs', 'applications-docs', false) ON CONFLICT (id) DO NOTHING;
CREATE POLICY "appdocs anon upload" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'applications-docs');
CREATE POLICY "appdocs admin read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'applications-docs' AND public.has_role(auth.uid(), 'super_admin'));

-- 11. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_engagement_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.referrals;
ALTER PUBLICATION supabase_realtime ADD TABLE public.referral_codes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurant_applications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rider_applications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.partner_applications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.donations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.green_actions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.member_offers;
ALTER TABLE public.platform_engagement_settings REPLICA IDENTITY FULL;
ALTER TABLE public.restaurant_applications REPLICA IDENTITY FULL;
ALTER TABLE public.rider_applications REPLICA IDENTITY FULL;
ALTER TABLE public.partner_applications REPLICA IDENTITY FULL;
ALTER TABLE public.donations REPLICA IDENTITY FULL;
ALTER TABLE public.member_offers REPLICA IDENTITY FULL;