-- Cleanup: remove duplicate deduct trigger (we already deduct in trg_prepare_entry_order_before_insert)
DROP TRIGGER IF EXISTS trg_entry_order_deduct ON public.online_orders;
DROP FUNCTION IF EXISTS public.deduct_entry_wallet_on_order() CASCADE;