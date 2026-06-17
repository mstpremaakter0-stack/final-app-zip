-- Phase 1: Performance indexes for 50k+ user scale
-- High-traffic composite indexes for filters that run together

-- ORDERS: dashboard stats (restaurant + created_at DESC), monthly revenue
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created_at ON public.orders (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_payment_status ON public.orders (restaurant_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_loyalty_phone ON public.orders (loyalty_phone) WHERE loyalty_phone IS NOT NULL;

-- SPIN RESULTS: dashboard "recent winners" + status filter
CREATE INDEX IF NOT EXISTS idx_spin_results_restaurant_status_created ON public.spin_results (restaurant_id, status, created_at DESC);

-- POS SALES: time-series reports
CREATE INDEX IF NOT EXISTS idx_pos_sales_restaurant_created ON public.pos_sales (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_sales_tip_staff ON public.pos_sales (tip_staff_id) WHERE tip_staff_id IS NOT NULL;

-- STAFF ATTENDANCE: open shifts + period reports
CREATE INDEX IF NOT EXISTS idx_attendance_staff_checkin ON public.staff_attendance (staff_id, check_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_open ON public.staff_attendance (restaurant_id, check_out_at) WHERE check_out_at IS NULL;

-- TIP TRANSACTIONS: staff wallet history
CREATE INDEX IF NOT EXISTS idx_tip_tx_staff_created ON public.tip_transactions (staff_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tip_tx_restaurant_created ON public.tip_transactions (restaurant_id, created_at DESC);

-- CUSTOMER REVIEWS: time-sorted listings
CREATE INDEX IF NOT EXISTS idx_customer_reviews_restaurant_created ON public.customer_reviews (restaurant_id, created_at DESC);

-- INVENTORY TRANSACTIONS: time-series reports
CREATE INDEX IF NOT EXISTS idx_inventory_tx_restaurant_created ON public.inventory_transactions (restaurant_id, created_at DESC);

-- LOYALTY TRANSACTIONS: customer history (phone + time)
CREATE INDEX IF NOT EXISTS idx_loyalty_tx_phone_created ON public.loyalty_transactions (phone, created_at DESC);

-- CREDIT TRANSACTIONS: restaurant ledger
CREATE INDEX IF NOT EXISTS idx_credit_tx_restaurant_created ON public.credit_transactions (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_tx_status ON public.credit_transactions (status) WHERE status = 'pending';

-- RESERVATIONS: customer phone lookup
CREATE INDEX IF NOT EXISTS idx_reservations_phone ON public.reservations (customer_phone);

-- ORDER ITEMS: menu item analytics (best-sellers)
CREATE INDEX IF NOT EXISTS idx_order_items_menu_item ON public.order_items (menu_item_id) WHERE menu_item_id IS NOT NULL;

-- CUSTOMER PROFILES: phone-based lookup for loyalty
CREATE INDEX IF NOT EXISTS idx_customer_profiles_restaurant_phone ON public.customer_profiles (restaurant_id, phone) WHERE phone IS NOT NULL;

-- CUSTOMER LOCATION PINGS: time-series purge
CREATE INDEX IF NOT EXISTS idx_loc_pings_created ON public.customer_location_pings (created_at DESC);

-- MENU ITEMS: visibility filter (customer menu)
CREATE INDEX IF NOT EXISTS idx_menu_restaurant_available ON public.menu_items (restaurant_id, is_available) WHERE is_available = true;

-- ADMIN ACTIONS: audit log time-series
CREATE INDEX IF NOT EXISTS idx_admin_actions_created ON public.admin_actions (created_at DESC);