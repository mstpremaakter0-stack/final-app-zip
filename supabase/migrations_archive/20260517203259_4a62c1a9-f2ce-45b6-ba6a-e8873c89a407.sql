DROP POLICY IF EXISTS "Entry user sees own profile" ON public.entry_users;
CREATE POLICY "Entry user sees own profile"
ON public.entry_users
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);

DROP POLICY IF EXISTS "Entry user updates own basic info" ON public.entry_users;
CREATE POLICY "Entry user updates own basic info"
ON public.entry_users
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND is_active IS TRUE
  AND wallet_balance >= 0
  AND verification_status IN ('unsubmitted'::public.entry_verification_status, 'pending'::public.entry_verification_status, 'approved'::public.entry_verification_status, 'rejected'::public.entry_verification_status)
);

DROP POLICY IF EXISTS "Admin manages entry users" ON public.entry_users;
CREATE POLICY "Admin manages entry users"
ON public.entry_users
FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);

DROP POLICY IF EXISTS "Entry user sees own txns" ON public.entry_wallet_transactions;
CREATE POLICY "Entry user sees own txns"
ON public.entry_wallet_transactions
FOR SELECT
TO authenticated
USING (
  entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);

DROP POLICY IF EXISTS "Entry user creates recharge request" ON public.entry_wallet_transactions;
CREATE POLICY "Entry user creates recharge request"
ON public.entry_wallet_transactions
FOR INSERT
TO authenticated
WITH CHECK (
  entry_user_id IN (
    SELECT id FROM public.entry_users
    WHERE user_id = auth.uid()
      AND is_active IS TRUE
      AND verification_status = 'approved'::public.entry_verification_status
  )
  AND type = 'recharge'::public.entry_txn_type
  AND status = 'pending'::public.entry_txn_status
);

DROP POLICY IF EXISTS "Admin manages txns" ON public.entry_wallet_transactions;
CREATE POLICY "Admin manages txns"
ON public.entry_wallet_transactions
FOR ALL
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);

DROP POLICY IF EXISTS "Entry user creates own orders" ON public.online_orders;
CREATE POLICY "Entry user creates own orders"
ON public.online_orders
FOR INSERT
TO authenticated
WITH CHECK (
  source = 'entry'::public.online_order_source
  AND entry_user_id IN (
    SELECT id FROM public.entry_users
    WHERE user_id = auth.uid()
      AND is_active IS TRUE
      AND verification_status = 'approved'::public.entry_verification_status
  )
);

DROP POLICY IF EXISTS "Entry user sees own orders" ON public.online_orders;
CREATE POLICY "Entry user sees own orders"
ON public.online_orders
FOR SELECT
TO authenticated
USING (
  entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
);