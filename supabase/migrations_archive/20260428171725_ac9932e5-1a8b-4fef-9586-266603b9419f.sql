-- Sync full Feature Matrix seed (so VS Code / Vercel new Supabase backends
-- get the same 36 rows that already exist in the live backend).
-- Defaults are only applied for NEW rows; existing rows keep their current toggles.
INSERT INTO public.tier_feature_matrix
  (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES
  ('spin','Spin Wheel','Customer spin & win prizes',true,true,true,true,1),
  ('upsell','Smart Upsell','Upsell rules & checkout suggestions',true,true,true,true,2),
  ('reviews','Customer Reviews','Star ratings & review comments',false,true,true,true,3),
  ('unlimited_menu','Unlimited Menu','Beyond 10 menu items',false,true,true,true,4),
  ('custom_domain','Custom Domain','Use own domain for menu',true,false,true,true,5),
  ('analytics','Advanced Analytics','Dashboard insights',true,false,true,true,6),
  ('lower_fee','Lower Platform Fee','Discounted fee tier',true,false,true,true,7),
  ('ai_suggestions','AI Suggestions','AI-powered upsell/recommendations',false,false,false,false,8),
  ('waiter_calls','Waiter Calls','Customer call-waiter button',true,true,true,true,9),
  ('customer_history','Customer History','Returning customer profiles',true,true,true,true,10),
  ('gift_cards','Gift Cards','Issue gift cards to customers',false,false,true,true,11),
  ('winners_ticker','Winners Ticker','Public winners feed display',false,true,true,true,12),
  ('preorders','Pre-Orders / Takeaway','Customers can schedule takeaway orders in advance',true,true,true,true,20),
  ('reservations','Table Reservations','Customers can book tables online',true,true,true,true,21),
  ('loyalty_program','Loyalty Program (Points)','Customers earn & redeem points',false,true,true,true,22),
  ('loyalty_offers_feature','Loyalty Offers / Discounts','Owner-created discount campaigns',true,true,true,true,23),
  ('memberships','Membership Cards & Tiers','VIP / Gold / Silver tier cards',true,false,true,true,24),
  ('happy_hour','Happy Hour Discounts','Time-based automatic discounts',false,true,true,true,25),
  ('weather_suggestions','Weather-based Suggestions','AI suggests dishes based on weather',true,true,true,true,26),
  ('tips_collection','Staff Tips Collection','Customers can tip staff via app',true,true,true,true,27),
  ('pos','POS / Manual Sales','Owner-side point-of-sale entry',false,true,true,true,28),
  ('whatsapp_marketing','WhatsApp Marketing','Bulk WhatsApp campaigns to customers',false,false,true,true,29),
  ('churn_winback','Churn Prediction & Win-Back','AI identifies lost customers',true,false,true,true,30),
  ('hot_zone_map','Customer Hot-Zone Map','See where customers come from',false,false,true,true,31),
  ('multi_outlet','Multi-Outlet Analytics','Compare multiple branches',true,false,true,true,32),
  ('personalized_offers','AI Personalized Offers','Per-customer AI-generated offers',false,false,true,true,33),
  ('voice_alerts','Voice Alerts (Bangla TTS)','Spoken order/waiter notifications',false,true,true,true,34),
  ('offline_pos','Offline POS Sync','POS works without internet, syncs later',true,true,true,true,35),
  ('birthday_club','Birthday & Anniversary Club','Auto birthday/anniversary greetings and rewards',false,true,true,true,36),
  ('welcome_vip','Welcome / VIP Greetings','New & VIP customer welcome flows',false,true,true,true,37),
  ('music_vibe','Music Vibe Voting','Customers vote on songs to play',false,true,true,true,38),
  ('staff_management','Staff Attendance & Performance','Track staff check-in, assign orders, performance dashboard',true,false,true,true,70),
  ('ai_stock_predictor','AI Stock Predictor','AI দিয়ে সামনের সপ্তাহের কাঁচামাল prediction (sales + expense data থেকে)',true,false,false,false,95),
  ('analytics_dashboard','Analytics Dashboard','Top items, dead stock, peak hours, P&L',false,true,true,true,100),
  ('inventory_management','Inventory & Recipe','Track raw materials, set recipes, auto-deduct on sale, wastage tracking',true,true,true,true,100),
  ('expense_tracker','Expense Tracker','Daily expenses + net profit calculation',false,true,true,true,101)
ON CONFLICT (feature_key) DO UPDATE SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();
-- Note: free/pro/platinum/credit_enabled are intentionally NOT overwritten on conflict,
-- so super admin's existing toggle choices in the live backend are preserved.