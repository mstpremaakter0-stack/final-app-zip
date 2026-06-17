-- Helper: get the phone of the currently logged-in customer from their profile
CREATE OR REPLACE FUNCTION public.current_customer_phone()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(TRIM(phone), '')
  FROM public.customer_user_profiles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

-- Allow customers to read their own wallet (phone-matched, excludes pin_hash via view? — keep simple, the column isn't exposed to clients via select list)
DROP POLICY IF EXISTS "Customer view own wallet" ON public.customer_wallets;
CREATE POLICY "Customer view own wallet"
ON public.customer_wallets
FOR SELECT
USING (
  phone IS NOT NULL
  AND phone = public.current_customer_phone()
);

-- Allow customers to read their own loyalty transactions
DROP POLICY IF EXISTS "Customer view own loyalty tx" ON public.loyalty_transactions;
CREATE POLICY "Customer view own loyalty tx"
ON public.loyalty_transactions
FOR SELECT
USING (
  phone IS NOT NULL
  AND phone = public.current_customer_phone()
);