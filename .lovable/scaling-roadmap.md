# Flavor! — Scaling Roadmap (Phase 5, deferred)

Implemented through Phase 4: indexes, observability, selective realtime → polling,
infinite scroll, edge in-memory cache with FRESH/SWR/ETag, three cached endpoints
(`menu-cached`, `restaurants-cached`, `loyalty-cached`) and a cache-metrics admin
dashboard. The items below are **not** implemented yet — promote them only when
the listed trigger fires.

| # | Investment | Trigger to start | Notes |
|---|------------|------------------|-------|
| 1 | **Upstash Redis** in front of edge cache | Sustained > 5k DAU **or** > 30% MISS rate visible in `/admin/cache-metrics` across regions | Shared cross-region cache, eliminates per-region warmups. Add `_shared/redis.ts` getCached wrapper + DB trigger → `cache-purge` edge fn. |
| 2 | **CDN image pipeline** (Cloudinary / imgproxy) | > 1 MB average page weight or LCP > 2.5s on 4G | Today Supabase Storage serves originals. Move menu_items.image through a transformer with WebP + responsive `srcset`. |
| 3 | **Database read replicas** | p95 DB latency > 200ms **or** > 70% CPU sustained on primary | Route read-only queries (menu, restaurants, leaderboards) to a replica via PgBouncer. |
| 4 | **Service split / queue layer** | Push fan-out > 50k/day or notification latency > 30s | Extract push-campaign-scheduler + send-push-notification into a worker queue (e.g. Inngest / QStash). |
| 5 | **Search service** | Customer menu search > 500 q/min or fuzzy-match becomes a feature ask | Postgres pg_trgm first; Typesense / Meilisearch only after that ceiling. |
| 6 | **Multi-region edge** | Cross-continent expansion | Today Deno Deploy regions are global by default — only matters when adding a *second* Supabase project. |

## How to know we crossed a threshold

The cache metrics dashboard is the canonical first signal — watch hit-rate, MISS
counts, and `STALE-ON-ERROR` occurrences. Combine with:

- Supabase `function_edge_logs` for cold-start frequency
- Supabase `postgres_logs` for slow queries
- Browser perf samples already captured by `src/lib/perfLog.ts`

## Explicitly NOT on the roadmap

- Microservices for their own sake — adds ops cost before traffic justifies it.
- Self-hosted Postgres — Supabase Pro covers us well past 10k DAU.
- Custom realtime infrastructure — current selective channels are within budget.
