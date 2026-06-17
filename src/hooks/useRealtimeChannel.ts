import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';

type PgEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*';

interface PostgresSub {
  event: PgEvent;
  schema?: string;
  table: string;
  filter?: string;
  callback: (payload: RealtimePostgresChangesPayload<any>) => void;
}

interface Options {
  /** Unique channel name (will be suffixed with timestamp on resubscribe) */
  name: string;
  enabled?: boolean;
  subscriptions: PostgresSub[];
}

/**
 * Thin abstraction over supabase.channel() — single mount/teardown surface
 * so we can swap providers (Pusher/Ably) later without touching components.
 */
export function useRealtimeChannel({ name, enabled = true, subscriptions }: Options) {
  const subsRef = useRef(subscriptions);
  subsRef.current = subscriptions;

  useEffect(() => {
    if (!enabled) return;
    const ch: RealtimeChannel = supabase.channel(`${name}-${Date.now()}`);
    for (const sub of subsRef.current) {
      (ch as any).on(
        'postgres_changes',
        { event: sub.event, schema: sub.schema ?? 'public', table: sub.table, ...(sub.filter ? { filter: sub.filter } : {}) },
        (payload: RealtimePostgresChangesPayload<any>) => {
          subsRef.current.find(s => s.table === sub.table && s.event === sub.event)?.callback(payload);
        },
      );
    }
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [name, enabled]);
}
