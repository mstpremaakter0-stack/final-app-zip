REVOKE ALL ON FUNCTION public.review_entry_wallet_transaction(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_entry_wallet_transaction(uuid, boolean) TO authenticated;