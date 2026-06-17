
ALTER TABLE public.rider_settlement_requests
  ADD COLUMN IF NOT EXISTS request_type text NOT NULL DEFAULT 'income_withdraw';

ALTER TABLE public.rider_settlement_requests
  DROP CONSTRAINT IF EXISTS rider_settlement_requests_request_type_check;

ALTER TABLE public.rider_settlement_requests
  ADD CONSTRAINT rider_settlement_requests_request_type_check
  CHECK (request_type IN ('cod_deposit','income_withdraw'));

UPDATE public.rider_settlement_requests
SET request_type = CASE WHEN method = 'cash' THEN 'cod_deposit' ELSE 'income_withdraw' END
WHERE request_type IS NULL OR request_type = 'income_withdraw';

CREATE INDEX IF NOT EXISTS idx_settle_rider_type
  ON public.rider_settlement_requests (rider_id, request_type, status);
