import { useCallback, useEffect, useRef, useState } from 'react';

interface UseAutoRefreshOptions {
  intervalMs: number;
  onRefresh: () => void | Promise<void>;
  enabled?: boolean;
}

/**
 * Auto-refreshes data on a fixed interval while the tab is visible.
 * Pauses when the tab is hidden and resumes when it becomes visible again.
 */
export function useAutoRefresh({ intervalMs, onRefresh, enabled = true }: UseAutoRefreshOptions) {
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number>(() => Date.now());
  const onRefreshRef = useRef(onRefresh);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const refreshNow = useCallback(async () => {
    try {
      await onRefreshRef.current();
    } finally {
      setLastRefreshedAt(Date.now());
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const start = () => {
      if (timerRef.current) return;
      timerRef.current = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void refreshNow();
        }
      }, intervalMs);
    };

    const stop = () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, intervalMs, refreshNow]);

  return { lastRefreshedAt, refreshNow };
}
