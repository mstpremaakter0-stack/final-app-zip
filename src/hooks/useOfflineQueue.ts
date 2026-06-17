import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

type QueuedAction = {
  id: string;
  table: string;
  op: 'update' | 'insert';
  payload: any;
  match?: { column: string; value: any };
  label?: string;
  ts: number;
};

const KEY = 'flavor.rider.offline.queue.v1';

function loadQueue(): QueuedAction[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function saveQueue(q: QueuedAction[]) {
  localStorage.setItem(KEY, JSON.stringify(q));
}

export function useOfflineQueue() {
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [queue, setQueue] = useState<QueuedAction[]>(loadQueue());
  const [flushing, setFlushing] = useState(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const enqueue = useCallback((action: Omit<QueuedAction, 'id' | 'ts'>) => {
    const item: QueuedAction = { ...action, id: crypto.randomUUID(), ts: Date.now() };
    const next = [...loadQueue(), item];
    saveQueue(next);
    setQueue(next);
    toast.info(`📴 Offline — "${action.label || 'action'}" queued`);
  }, []);

  const flush = useCallback(async () => {
    if (flushing) return;
    const items = loadQueue();
    if (items.length === 0) return;
    setFlushing(true);
    const remaining: QueuedAction[] = [];
    for (const it of items) {
      try {
        if (it.op === 'update' && it.match) {
          const { error } = await (supabase as any).from(it.table).update(it.payload).eq(it.match.column, it.match.value);
          if (error) remaining.push(it);
        } else if (it.op === 'insert') {
          const { error } = await (supabase as any).from(it.table).insert(it.payload);
          if (error) remaining.push(it);
        }
      } catch {
        remaining.push(it);
      }
    }
    saveQueue(remaining);
    setQueue(remaining);
    setFlushing(false);
    const synced = items.length - remaining.length;
    if (synced > 0) toast.success(`✅ ${synced}টি queued action sync হয়েছে`);
  }, [flushing]);

  useEffect(() => {
    if (online && queue.length > 0) flush();
  }, [online, queue.length, flush]);

  /** Try direct; on network failure, queue and return queued=true. */
  const run = useCallback(async (action: Omit<QueuedAction, 'id' | 'ts'>) => {
    if (!online) { enqueue(action); return { queued: true }; }
    try {
      if (action.op === 'update' && action.match) {
        const { error } = await (supabase as any).from(action.table).update(action.payload).eq(action.match.column, action.match.value);
        if (error) throw error;
      } else if (action.op === 'insert') {
        const { error } = await (supabase as any).from(action.table).insert(action.payload);
        if (error) throw error;
      }
      return { queued: false };
    } catch (e: any) {
      if (!navigator.onLine || /network|fetch/i.test(e?.message || '')) {
        enqueue(action);
        return { queued: true };
      }
      throw e;
    }
  }, [online, enqueue]);

  return { online, queue, flushing, enqueue, flush, run };
}
