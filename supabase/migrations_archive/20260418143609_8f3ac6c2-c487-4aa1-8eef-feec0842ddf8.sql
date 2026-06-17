INSERT INTO public.tier_feature_matrix (feature_key, label, description, free_enabled, pro_enabled, platinum_enabled, credit_enabled, sort_order)
VALUES ('ai_stock_predictor', 'AI Stock Predictor', 'AI দিয়ে সামনের সপ্তাহের কাঁচামাল prediction (sales + expense data থেকে)', false, false, true, true, 95)
ON CONFLICT (feature_key) DO UPDATE SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  platinum_enabled = true,
  credit_enabled = true;