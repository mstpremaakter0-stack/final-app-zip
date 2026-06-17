
-- Add 'restore' value to enum (separate statement before being used)
ALTER TYPE public.inventory_tx_type ADD VALUE IF NOT EXISTS 'restore';
