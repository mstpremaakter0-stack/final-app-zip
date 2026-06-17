-- ========================================
-- Flavor! — Demo Seed Data
-- ========================================
-- চালান: supabase db execute --file supabase/seed.sql
-- অথবা: psql $DATABASE_URL -f supabase/seed.sql
--
-- ⚠️  IMPORTANT: প্রথমে আপনাকে admin account তৈরি করে
-- /admin-portal-x7k9/setup এ গিয়ে super admin claim করতে হবে।
-- তারপর এই script চালালে সেই admin user এর owner হিসেবে
-- ৩টা demo restaurant তৈরি হবে।
-- ========================================

DO $$
DECLARE
  v_owner_id uuid;
  v_rest1 uuid := gen_random_uuid();
  v_rest2 uuid := gen_random_uuid();
  v_rest3 uuid := gen_random_uuid();
BEGIN
  -- প্রথম super admin user কে owner বানাই
  SELECT user_id INTO v_owner_id
  FROM public.user_roles
  WHERE role = 'super_admin'
  LIMIT 1;

  IF v_owner_id IS NULL THEN
    RAISE NOTICE '⚠️  কোনো super admin নেই। আগে /admin-portal-x7k9/setup এ গিয়ে claim করুন।';
    RETURN;
  END IF;

  -- ============ Restaurant 1: Spice Garden ============
  INSERT INTO public.restaurants (id, owner_id, name, slug, address, phone, currency, is_active)
  VALUES (v_rest1, v_owner_id, 'Spice Garden', 'spice-garden',
          'Dhanmondi 27, Dhaka', '+8801711000001', 'BDT', true)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.menu_items (restaurant_id, name, name_bn, price, category, is_available) VALUES
    (v_rest1, 'Chicken Biryani', 'চিকেন বিরিয়ানি', 280, 'Main', true),
    (v_rest1, 'Beef Tehari',     'বিফ তেহারি',     320, 'Main', true),
    (v_rest1, 'Mutton Kacchi',   'মাটন কাচ্চি',    450, 'Main', true),
    (v_rest1, 'Chicken Roast',   'চিকেন রোস্ট',    180, 'Main', true),
    (v_rest1, 'Borhani',         'বোরহানি',         60,  'Drinks', true),
    (v_rest1, 'Mishti Doi',      'মিষ্টি দই',       80,  'Dessert', true);

  -- ============ Restaurant 2: Café Riverside ============
  INSERT INTO public.restaurants (id, owner_id, name, slug, address, phone, currency, is_active)
  VALUES (v_rest2, v_owner_id, 'Café Riverside', 'cafe-riverside',
          'Gulshan 2, Dhaka', '+8801711000002', 'BDT', true)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.menu_items (restaurant_id, name, name_bn, price, category, is_available) VALUES
    (v_rest2, 'Cappuccino',       'ক্যাপুচিনো',     180, 'Coffee', true),
    (v_rest2, 'Latte',             'ল্যাটে',         200, 'Coffee', true),
    (v_rest2, 'Club Sandwich',    'ক্লাব স্যান্ডউইচ', 320, 'Snacks', true),
    (v_rest2, 'Margherita Pizza', 'মার্গারিটা পিজ্জা', 450, 'Pizza', true),
    (v_rest2, 'Chocolate Cake',   'চকলেট কেক',      220, 'Dessert', true);

  -- ============ Restaurant 3: Tandoor House ============
  INSERT INTO public.restaurants (id, owner_id, name, slug, address, phone, currency, is_active)
  VALUES (v_rest3, v_owner_id, 'Tandoor House', 'tandoor-house',
          'Banani 11, Dhaka', '+8801711000003', 'BDT', true)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.menu_items (restaurant_id, name, name_bn, price, category, is_available) VALUES
    (v_rest3, 'Chicken Tikka',  'চিকেন টিক্কা',  280, 'Tandoor', true),
    (v_rest3, 'Seekh Kabab',    'শিক কাবাব',     220, 'Tandoor', true),
    (v_rest3, 'Naan',            'নান',           40,  'Bread', true),
    (v_rest3, 'Butter Chicken', 'বাটার চিকেন',   380, 'Curry', true),
    (v_rest3, 'Lassi',           'লাচ্ছি',        80,  'Drinks', true);

  -- Tables for each restaurant
  INSERT INTO public.tables (restaurant_id, label, capacity)
  SELECT r.id, 'T' || g, 4
  FROM (VALUES (v_rest1), (v_rest2), (v_rest3)) AS r(id),
       generate_series(1, 8) AS g;

  RAISE NOTICE '✅ Seed complete! ৩টা restaurant, ১৬টা menu items, ২৪টা tables তৈরি হয়েছে।';
  RAISE NOTICE '   Owner: %', v_owner_id;
END $$;
