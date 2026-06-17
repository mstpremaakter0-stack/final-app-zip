-- Performance batch 2: fix all missing restaurant_id / FK indexes
-- These cause full table scans when restaurants grows to 10,000+

-- restaurant_expenses — fetched per owner every page load
CREATE INDEX IF NOT EXISTS idx_restaurant_expenses_restaurant
  ON public.restaurant_expenses (restaurant_id, expense_date DESC);

-- staff_tips — fetched on every staff tips page
CREATE INDEX IF NOT EXISTS idx_staff_tips_restaurant
  ON public.staff_tips (restaurant_id);

-- tip_transactions — fetched per restaurant + per staff
CREATE INDEX IF NOT EXISTS idx_tip_transactions_restaurant
  ON public.tip_transactions (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tip_transactions_staff
  ON public.tip_transactions (staff_id);

-- combo_deals — fetched per restaurant for menu
CREATE INDEX IF NOT EXISTS idx_combo_deals_restaurant
  ON public.combo_deals (restaurant_id);

-- prize_templates — fetched per restaurant for spin wheel
CREATE INDEX IF NOT EXISTS idx_prize_templates_restaurant
  ON public.prize_templates (restaurant_id);

-- push_campaigns — used for notification sending
CREATE INDEX IF NOT EXISTS idx_push_campaigns_restaurant
  ON public.push_campaigns (restaurant_id);

-- auto_discount_rules — checked on every order
CREATE INDEX IF NOT EXISTS idx_auto_discount_rules_restaurant
  ON public.auto_discount_rules (restaurant_id);

-- cash_shift_movements — fetched per shift
CREATE INDEX IF NOT EXISTS idx_cash_shift_movements_restaurant
  ON public.cash_shift_movements (restaurant_id);

-- customer_behavior_events — analytics queries
CREATE INDEX IF NOT EXISTS idx_customer_behavior_restaurant
  ON public.customer_behavior_events (restaurant_id, created_at DESC);

-- customer_wishlists — fetched per user (auth user_id)
CREATE INDEX IF NOT EXISTS idx_customer_wishlists_user
  ON public.customer_wishlists (user_id);
CREATE INDEX IF NOT EXISTS idx_customer_wishlists_restaurant
  ON public.customer_wishlists (restaurant_id);

-- owner_settlement_requests — owner finance page
CREATE INDEX IF NOT EXISTS idx_owner_settlement_restaurant
  ON public.owner_settlement_requests (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_owner_settlement_owner
  ON public.owner_settlement_requests (owner_id, requested_at DESC);

-- payment_verifications — joined on order_id frequently
CREATE INDEX IF NOT EXISTS idx_payment_verifications_order
  ON public.payment_verifications (order_id);

-- pos_sales — customer loyalty lookup by phone
CREATE INDEX IF NOT EXISTS idx_pos_sales_customer_phone
  ON public.pos_sales (customer_phone);

-- spin_results — joined on order_id
CREATE INDEX IF NOT EXISTS idx_spin_results_order
  ON public.spin_results (order_id);

-- surprise_coupons — looked up by phone
CREATE INDEX IF NOT EXISTS idx_surprise_coupons_phone
  ON public.surprise_coupons (customer_phone);
