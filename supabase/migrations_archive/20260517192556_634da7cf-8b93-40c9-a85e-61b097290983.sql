CREATE TABLE IF NOT EXISTS public.customer_app_settings (
  id integer PRIMARY KEY DEFAULT 1,
  senior_mode_enabled boolean NOT NULL DEFAULT true,
  show_images_enabled boolean NOT NULL DEFAULT true,
  cache_clear_enabled boolean NOT NULL DEFAULT true,
  wifi_autoupdate_enabled boolean NOT NULL DEFAULT true,
  network_diag_enabled boolean NOT NULL DEFAULT true,
  privacy_enabled boolean NOT NULL DEFAULT true,
  data_collection_enabled boolean NOT NULL DEFAULT true,
  third_party_enabled boolean NOT NULL DEFAULT true,
  general_enabled boolean NOT NULL DEFAULT true,
  about_enabled boolean NOT NULL DEFAULT true,
  hotline_enabled boolean NOT NULL DEFAULT true,
  app_version text NOT NULL DEFAULT 'v1.0.0',
  hotline_phone text NOT NULL DEFAULT '16263',
  about_text text NOT NULL DEFAULT 'Flavor অনলাইন ডেলিভারি',
  privacy_text text NOT NULL DEFAULT 'শীঘ্রই আসছে',
  data_collection_text text NOT NULL DEFAULT 'শীঘ্রই আসছে',
  third_party_text text NOT NULL DEFAULT 'শীঘ্রই আসছে',
  general_text text NOT NULL DEFAULT 'শীঘ্রই আসছে',
  senior_mode_label text NOT NULL DEFAULT 'বড়দের ভার্সন',
  senior_mode_sub text NOT NULL DEFAULT 'ফন্ট বড় ও ফিচার সহজ',
  show_images_label text NOT NULL DEFAULT 'ছবি প্রদর্শন',
  cache_clear_label text NOT NULL DEFAULT 'ক্যাশ পরিষ্কার করুন',
  wifi_autoupdate_label text NOT NULL DEFAULT 'WiFi-তে অটো আপডেট',
  network_diag_label text NOT NULL DEFAULT 'নেটওয়ার্ক ডায়াগনস্টিক',
  privacy_label text NOT NULL DEFAULT 'প্রাইভেসি ম্যানেজমেন্ট',
  data_collection_label text NOT NULL DEFAULT 'ব্যক্তিগত তথ্য সংগ্রহ তালিকা',
  third_party_label text NOT NULL DEFAULT 'তৃতীয় পক্ষের তথ্য শেয়ারিং',
  general_label text NOT NULL DEFAULT 'সাধারণ',
  general_sub text NOT NULL DEFAULT 'চ্যাট, রিকোয়েস্ট সেটিংস ইত্যাদি',
  about_label text NOT NULL DEFAULT 'Flavor সম্পর্কে',
  hotline_label text NOT NULL DEFAULT 'হটলাইন',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.customer_app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.customer_app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view customer app settings"
  ON public.customer_app_settings FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Super admins can update customer app settings"
  ON public.customer_app_settings FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Super admins can insert customer app settings"
  ON public.customer_app_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_app_settings;
ALTER TABLE public.customer_app_settings REPLICA IDENTITY FULL;