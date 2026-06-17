-- ========== 1. CUSTOMER BLACKLIST (platform-wide) ==========
CREATE TABLE IF NOT EXISTS public.customer_blacklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  reason text,
  blocked_by uuid REFERENCES auth.users(id),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_blacklist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admin manage blacklist platform"
  ON public.customer_blacklist FOR ALL
  USING (is_super_admin())
  WITH CHECK (is_super_admin());

-- helper: is phone blacklisted (active)
CREATE OR REPLACE FUNCTION public.is_phone_blacklisted(_phone text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.customer_blacklist
    WHERE phone = _phone
      AND (expires_at IS NULL OR expires_at > now())
  );
$$;

-- block orders from blacklisted phones
CREATE OR REPLACE FUNCTION public.block_blacklisted_orders()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.customer_phone IS NOT NULL AND public.is_phone_blacklisted(NEW.customer_phone) THEN
    RAISE EXCEPTION 'This phone number is blocked from placing orders. Please contact support.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_blacklisted_orders ON public.orders;
CREATE TRIGGER trg_block_blacklisted_orders
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.block_blacklisted_orders();

-- audit log for blacklist
CREATE OR REPLACE FUNCTION public.log_blacklist_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (COALESCE(NEW.blocked_by, auth.uid()), 'blacklist_add', 'phone', NULL,
      jsonb_build_object('phone', NEW.phone, 'reason', NEW.reason, 'expires_at', NEW.expires_at));
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.admin_actions(admin_user_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), 'blacklist_remove', 'phone', NULL,
      jsonb_build_object('phone', OLD.phone));
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_log_blacklist ON public.customer_blacklist;
CREATE TRIGGER trg_log_blacklist
  AFTER INSERT OR DELETE ON public.customer_blacklist
  FOR EACH ROW EXECUTE FUNCTION public.log_blacklist_change();

-- ========== 2. RATE LIMITS (per-restaurant orders/hour) ==========
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS max_orders_per_hour integer NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.restaurants.max_orders_per_hour IS '0 = unlimited; otherwise max new orders per rolling hour';

CREATE OR REPLACE FUNCTION public.enforce_order_rate_limit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_limit integer;
  v_count integer;
BEGIN
  SELECT max_orders_per_hour INTO v_limit
  FROM public.restaurants WHERE id = NEW.restaurant_id;

  IF v_limit IS NULL OR v_limit <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.orders
  WHERE restaurant_id = NEW.restaurant_id
    AND created_at > now() - interval '1 hour';

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'Restaurant order rate limit reached (% per hour). Please try again later.', v_limit;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_rate_limit ON public.orders;
CREATE TRIGGER trg_enforce_order_rate_limit
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_rate_limit();

-- ========== 3. AUDIT LOG RETENTION (1 year) ==========
CREATE OR REPLACE FUNCTION public.purge_old_audit_logs()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Only super admin can purge audit logs';
  END IF;
  DELETE FROM public.admin_actions WHERE created_at < now() - interval '1 year';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- ========== 4. INDEX for audit log search ==========
CREATE INDEX IF NOT EXISTS idx_admin_actions_created ON public.admin_actions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_actions_action ON public.admin_actions(action);
CREATE INDEX IF NOT EXISTS idx_customer_blacklist_phone ON public.customer_blacklist(phone);