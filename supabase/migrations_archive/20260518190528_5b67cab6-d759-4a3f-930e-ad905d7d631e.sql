-- Add on_the_way to order status enum
ALTER TYPE online_order_status ADD VALUE IF NOT EXISTS 'on_the_way' BEFORE 'delivered';

-- Add timestamp + proof columns
ALTER TABLE public.online_orders
  ADD COLUMN IF NOT EXISTS on_the_way_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_proof_url TEXT;

-- Storage bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('delivery-proofs', 'delivery-proofs', true)
ON CONFLICT (id) DO NOTHING;

-- Public read for delivery proofs
DROP POLICY IF EXISTS "Public can view delivery proofs" ON storage.objects;
CREATE POLICY "Public can view delivery proofs"
ON storage.objects FOR SELECT
USING (bucket_id = 'delivery-proofs');

-- Authenticated users (riders) can upload
DROP POLICY IF EXISTS "Authenticated can upload delivery proofs" ON storage.objects;
CREATE POLICY "Authenticated can upload delivery proofs"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'delivery-proofs');