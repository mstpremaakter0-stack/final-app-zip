import { supabase } from '@/integrations/supabase/client';

/**
 * Basic DB-based rate limit. Returns true if allowed, false if blocked.
 * Note: this is an ad-hoc implementation — proper IP-level rate limiting
 * requires platform-level infrastructure not yet available.
 */
export async function checkRateLimit(
  key: string,
  maxRequests = 5,
  windowSeconds = 60
): Promise<boolean> {
  try {
    const { data, error } = await (supabase as any).rpc('check_rate_limit', {
      _key: key,
      _max_requests: maxRequests,
      _window_seconds: windowSeconds,
    });
    if (error) return true; // fail open on errors
    return data === true;
  } catch {
    return true;
  }
}
