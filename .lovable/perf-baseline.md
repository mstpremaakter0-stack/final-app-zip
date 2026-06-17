# Performance Baseline (pre-optimization)

Captured before Phase 1 migration begins. Use as comparison after each sub-phase.

## Realtime channels
- Total `.channel()` call sites: **36**
- Owner dashboard (typical session): ~12 concurrent
- Customer session: ~4 concurrent

## Hot tables (estimated query frequency)
- `online_orders` — per few seconds (owner)
- `menu_items` — per page load (customer)
- `orders` — per few seconds (kitchen/owner)
- `restaurants` — per page (customer)

## Known bottlenecks
- `useEngagement.tsx` opens 5 channels per restaurant
- No DB indexes on `(restaurant_id, created_at DESC)` patterns → fixed in Phase 0
- Polling absent → every dynamic UI is realtime

## After each phase, document
- Channel count delta
- Avg query latency (Supabase dashboard → Reports → Query Performance)
- Mobile battery drop / RAM (Chrome DevTools → Performance)
