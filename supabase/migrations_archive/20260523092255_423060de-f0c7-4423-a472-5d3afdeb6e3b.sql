
-- Add client_uuid columns for idempotency on offline-queued mutations.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS client_uuid text;
ALTER TABLE public.online_orders ADD COLUMN IF NOT EXISTS client_uuid text;

-- Defensive: in case earlier rows already collided on client_uuid, null out duplicates
-- so the unique index can be created without failure.
WITH dups AS (
  SELECT ctid, client_uuid,
         row_number() OVER (PARTITION BY client_uuid ORDER BY created_at NULLS LAST, ctid) AS rn
  FROM public.orders
  WHERE client_uuid IS NOT NULL
)
UPDATE public.orders o
SET client_uuid = NULL
FROM dups d
WHERE o.ctid = d.ctid AND d.rn > 1;

WITH dups AS (
  SELECT ctid, client_uuid,
         row_number() OVER (PARTITION BY client_uuid ORDER BY created_at NULLS LAST, ctid) AS rn
  FROM public.online_orders
  WHERE client_uuid IS NOT NULL
)
UPDATE public.online_orders o
SET client_uuid = NULL
FROM dups d
WHERE o.ctid = d.ctid AND d.rn > 1;

-- Partial unique indexes — NULL rows (legacy) stay allowed; only real client_uuids must be unique.
CREATE UNIQUE INDEX IF NOT EXISTS orders_client_uuid_unique
  ON public.orders (client_uuid) WHERE client_uuid IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS online_orders_client_uuid_unique
  ON public.online_orders (client_uuid) WHERE client_uuid IS NOT NULL;
