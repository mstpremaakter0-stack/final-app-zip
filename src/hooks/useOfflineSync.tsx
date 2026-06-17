import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  listQueue,
  dequeue,
  markFailure,
  moveToDead,
  deadJobCount,
  QueuedJob,
  APP_VERSION,
} from '@/lib/offlineQueue';
import { withFlushLock, broadcastFlushed, onFlushBroadcast } from '@/lib/syncLock';
import { toast } from '@/hooks/use-toast';

const MAX_RETRIES = 5;

export const useOnlineStatus = () => {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
};

type SyncOutcome =
  | { ok: true }
  | { ok: false; permanent: false; error: string }
  | { ok: false; permanent: true; reason: 'stock_out' | 'version_mismatch' | 'permanent_error'; error: string };
type FailureOutcome = Exclude<SyncOutcome, { ok: true }>;

const classifyError = (e: any): SyncOutcome => {
  const code = e?.code as string | undefined;
  const msg = (e?.message || String(e || '')).toLowerCase();
  // Idempotency hit — server already has this row. Treat as success.
  if (code === '23505' || msg.includes('duplicate key') || msg.includes('duplicate')) {
    return { ok: true };
  }
  // Stock-out / unavailable item — permanent, surface to user.
  if (
    code === '23514' ||
    msg.includes('out of stock') ||
    msg.includes('stock') ||
    msg.includes('unavailable') ||
    msg.includes('sold out')
  ) {
    return { ok: false, permanent: true, reason: 'stock_out', error: e?.message || 'Out of stock' };
  }
  // Schema mismatch (column missing, not-null violation on new required col, etc.)
  if (code === '42703' || code === '23502' || msg.includes('column') && msg.includes('does not exist')) {
    return { ok: false, permanent: true, reason: 'version_mismatch', error: e?.message || 'Schema mismatch' };
  }
  // Auth / RLS — permanent for this job (caller is unauthenticated or denied).
  if (code === '42501' || msg.includes('row-level security') || msg.includes('jwt')) {
    return { ok: false, permanent: true, reason: 'permanent_error', error: e?.message || 'Not authorized' };
  }
  return { ok: false, permanent: false, error: e?.message || String(e) };
};

const syncJob = async (job: QueuedJob): Promise<SyncOutcome> => {
  try {
    if (job.kind === 'customer_order') {
      const { error } = await supabase.from('orders').insert(job.payload);
      if (error) {
        const c = classifyError(error);
        if (!c.ok) return c;
      }
      if (job.items.length) {
        const { error: itemsErr } = await supabase.from('order_items').insert(job.items);
        if (itemsErr) {
          const c = classifyError(itemsErr);
          if (!c.ok) return c;
        }
      }
      return { ok: true };
    }
    if (job.kind === 'pos_sale') {
      const { error } = await (supabase as any).from('pos_sales').insert(job.payload);
      if (error) {
        const c = classifyError(error);
        if (!c.ok) return c;
      }
      if (job.items.length) {
        const { error: itemsErr } = await (supabase as any).from('pos_sale_items').insert(job.items);
        if (itemsErr) {
          const c = classifyError(itemsErr);
          if (!c.ok) return c;
        }
      }
      return { ok: true };
    }
    if (job.kind === 'online_order') {
      const { error } = await (supabase as any).from('online_orders').insert(job.payload);
      if (error) {
        const c = classifyError(error);
        if (!c.ok) return c;
      }
      return { ok: true };
    }
    return { ok: false, permanent: true, reason: 'permanent_error', error: 'Unknown job kind' };
  } catch (e: any) {
    return classifyError(e);
  }
};

const notifyStockOut = (job: QueuedJob) => {
  const code = job.kind === 'online_order' ? (job.payload?.order_code ?? job.client_uuid.slice(0, 6)) : job.client_uuid.slice(0, 6);
  toast({
    title: '❌ অর্ডার বাতিল হয়েছে',
    description: `অর্ডার #${code} stock শেষ হওয়ায় গ্রহণ করা যায়নি।`,
    variant: 'destructive',
  });
  // Best-effort Web Notification if permission already granted.
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('অর্ডার বাতিল', {
        body: `অর্ডার #${code} stock শেষ হওয়ায় বাতিল হয়েছে।`,
      });
    }
  } catch { /* ignore */ }
};

export const useOfflineSync = () => {
  const online = useOnlineStatus();
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);

  const refresh = useCallback(async () => {
    const [q, d] = await Promise.all([listQueue(), deadJobCount()]);
    setPending(q.length);
    setFailed(d);
  }, []);

  const flush = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const result = await withFlushLock(async () => {
        const queue = await listQueue();
        if (queue.length === 0) return 0;
        const CONCURRENCY = 5;
        let synced = 0;
        for (let i = 0; i < queue.length; i += CONCURRENCY) {
          const batch = queue.slice(i, i + CONCURRENCY);
          await Promise.all(batch.map(async (job) => {
            // Skip jobs queued by a much older app version — surface for manual review.
            if (job.app_version && job.app_version !== APP_VERSION) {
              // Soft version check: only block if obviously different — server insert will catch real issues.
              // We still attempt; only mismatched schema errors trip version_mismatch.
            }
            const outcome = await syncJob(job);
            if (outcome.ok) {
              await dequeue(job.client_uuid);
              synced++;
              return;
            }
            const failure = outcome as FailureOutcome;
            if (failure.permanent) {
              await moveToDead(job.client_uuid, failure.reason, failure.error);
              if (failure.reason === 'stock_out') notifyStockOut(job);
              return;
            }
            const nextCount = (job.retry_count ?? 0) + 1;
            if (nextCount >= MAX_RETRIES) {
              await moveToDead(job.client_uuid, 'permanent_error', failure.error);
            } else {
              await markFailure(job.client_uuid, failure.error);
            }
          }));
        }
        return synced;
      });
      if (result === null) {
        // Another tab holds the lock — they'll broadcast when done.
        return;
      }
      if (result > 0) {
        broadcastFlushed(result);
        toast({
          title: `🔄 ${result} টি অর্ডার sync হয়েছে`,
          description: 'অফলাইন queue থেকে server-এ পাঠানো হয়েছে।',
        });
      }
    } finally {
      setSyncing(false);
      syncingRef.current = false;
      await refresh();
    }
  }, [refresh]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (online) flush();
  }, [online, flush]);

  // Listen for Background Sync wake-up from the service worker.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'flush-offline-queue') flush();
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, [flush]);

  // Listen for cross-tab flush broadcasts so this tab refreshes its counts.
  useEffect(() => {
    const off = onFlushBroadcast(() => { refresh(); });
    return off;
  }, [refresh]);

  return { online, pending, failed, syncing, flush, refresh };
};
