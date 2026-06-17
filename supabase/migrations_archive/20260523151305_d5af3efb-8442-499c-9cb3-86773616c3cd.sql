
ALTER TABLE public.entry_wallet_transactions
  ADD COLUMN IF NOT EXISTS proof_image_url TEXT,
  ADD COLUMN IF NOT EXISTS payout_account_id UUID REFERENCES public.platform_payout_accounts(id) ON DELETE SET NULL;
