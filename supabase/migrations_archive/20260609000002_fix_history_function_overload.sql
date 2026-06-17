-- Drop the duplicate 2-param function I accidentally created.
-- The original 3-param function (uuid, text, text) is correct and must be kept.
DROP FUNCTION IF EXISTS public.get_customer_history(text, uuid);
