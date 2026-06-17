---
name: Performance & Security Audit
description: All scale-related decisions made during the 10K restaurant / 10M user performance audit.
---

## DB Migrations Applied
- Migration `20260609100001`: customer_wallets.phone index, orders takeaway partial index.
- Migration `20260609100002`: 22 indexes on restaurant_expenses, staff_tips, tip_transactions, combo_deals, prize_templates, push_campaigns, auto_discount_rules, cash_shift_movements, customer_behavior_events, customer_wishlists (user_id + restaurant_id), owner_settlement_requests (restaurant_id + owner_id), payment_verifications.order_id, pos_sales.customer_phone, spin_results.order_id, surprise_coupons.customer_phone, tip_transactions.staff_id.

## Polling Interval Rules
**Why:** At 10K restaurants with 100 active owner tabs each, a 5s poll = 120 requests/min per user.
**Rule:** Nothing polls faster than 10s (rider request alert). Everything else 20-30s minimum.
- Rider new-request alert: 10s (job-critical, rider misses order if slow)
- Customer order status / PreOrderConfirm: 20s (backed by realtime, poll is safety net)
- All other owner/rider/admin polls: 30s
- Public pages (PublicWinners): 60s

## GlobalAlerts.tsx channel Date.now() is intentional
The pattern removes the previous channel before creating a new one with a fresh name. This forces Supabase to create a clean channel on reconnect — NOT a leak.

## AdminFinance orders query
**Why:** Previously fetched ALL orders with no limit. At 10M orders this downloads GB of data.
**Fix:** Added `.gte('created_at', since_12_months).limit(100_000)`. Labels updated to say "last 12m".

## useWishlist security
Both `useWishlist()` and `useWishlistIds()` had no `.eq('user_id', user.id)` filter.
**Why:** Without RLS or this filter, all users' wishlists could be returned to any authenticated user.
**Fix:** Added explicit user_id filter + limit to both hooks.

## useServiceKillSwitches
Loads all `restaurant_service_overrides` into a module-level cache (not per-component).
At 10K restaurants × 10 services = 100K rows possible. Added `.limit(5000)` as safety net.
The module cache pattern (singleton) is intentional and correct — don't change it.

## RiderOrderDetail select('*')
Changed to explicit column list to avoid transferring 50+ columns on a frequently-polled query.
