INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES
  ('online_order', 'Online Delivery', 'Online order, menu control & settings (🛵 Online Delivery page)', true, true, true, true, 40),
  ('entry_dashboard', 'Entry Dashboard', 'Order entry portal for delivery staff (🚪 Entry Dashboard)', true, true, true, true, 41)
ON CONFLICT (feature_key) DO NOTHING;