ALTER TABLE public.restaurants REPLICA IDENTITY FULL;
ALTER TABLE public.restaurant_feature_overrides REPLICA IDENTITY FULL;
ALTER TABLE public.tier_feature_matrix REPLICA IDENTITY FULL;

ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.restaurant_feature_overrides;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tier_feature_matrix;