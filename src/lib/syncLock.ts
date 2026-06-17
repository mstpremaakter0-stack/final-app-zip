// Cross-tab mutex to ensure only ONE tab flushes the outbox at a time.
// Primary: Web Locks API (Chrome, Edge, Safari 15.4+, Firefox 96+).
// Fallback: IndexedDB-backed lock with a holder id + TTL.
//
// On success, broadcasts 'outbox-flushed' on a BroadcastChannel so other tabs
// can refresh their pending count and invalidate queries.

const CHANNEL_NAME = 'flavor-outbox';
const LOCK_NAME = 'flavor-outbox-flush';

let bc: BroadcastChannel | null = null;
const getChannel = (): BroadcastChannel | null => {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!bc) bc = new BroadcastChannel(CHANNEL_NAME);
  return bc;
};

export const broadcastFlushed = (synced: number) => {
  try { getChannel()?.postMessage({ type: 'outbox-flushed', synced, at: Date.now() }); } catch { /* ignore */ }
};

export const onFlushBroadcast = (cb: (msg: { synced: number; at: number }) => void) => {
  const ch = getChannel();
  if (!ch) return () => undefined;
  const handler = (e: MessageEvent) => {
    if (e.data?.type === 'outbox-flushed') cb({ synced: e.data.synced, at: e.data.at });
  };
  ch.addEventListener('message', handler);
  return () => ch.removeEventListener('message', handler);
};

/**
 * Run `task` while holding the cross-tab outbox lock. Returns null if the
 * lock could not be acquired (another tab is flushing) — caller should treat
 * this as "no-op, someone else handled it".
 */
export const withFlushLock = async <T>(task: () => Promise<T>): Promise<T | null> => {
  // Primary path — Web Locks API.
  const navAny = navigator as any;
  if (navAny?.locks?.request) {
    return new Promise<T | null>((resolve, reject) => {
      navAny.locks
        .request(LOCK_NAME, { ifAvailable: true }, async (lock: any) => {
          if (!lock) {
            resolve(null);
            return;
          }
          try {
            const result = await task();
            resolve(result);
          } catch (e) {
            reject(e);
          }
        })
        .catch((e: unknown) => reject(e));
    });
  }
  // Fallback path — localStorage TTL lock (best-effort; only used on very old browsers).
  const KEY = '__flavor_outbox_lock__';
  const TTL = 30_000;
  const now = Date.now();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const { expires_at } = JSON.parse(raw);
      if (expires_at > now) return null; // held by someone else
    }
    const holder = `${now}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(KEY, JSON.stringify({ holder, expires_at: now + TTL }));
    try {
      return await task();
    } finally {
      const cur = localStorage.getItem(KEY);
      if (cur && JSON.parse(cur).holder === holder) localStorage.removeItem(KEY);
    }
  } catch {
    // If storage fails entirely, just run the task (degenerate case).
    return task();
  }
};
