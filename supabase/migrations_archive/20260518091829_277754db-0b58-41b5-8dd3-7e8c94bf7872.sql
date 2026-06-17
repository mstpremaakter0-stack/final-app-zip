ALTER TABLE public.restaurants 
ADD COLUMN IF NOT EXISTS online_promo_sections jsonb NOT NULL DEFAULT '{"flash":true,"combo":true,"hot":true,"trending":true}'::jsonb;