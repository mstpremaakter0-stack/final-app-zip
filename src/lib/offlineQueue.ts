// IndexedDB queue + local cache for offline-first behavior.
// v3: outbox jobs now carry retry_count, status, last_error, app_version.
// New `dead_jobs` store holds jobs that have exhausted retries — visible in
// the Sync Errors page so the user can retry or discard them.
//
// Multi-tab safety: onversionchange/onblocked close stale connections.

const DB_NAME = 'flavor_offline';
const DB_VERSION = 3; // v1: outbox. v2: + local_cache. v3: + dead_jobs, retry fields.
const STORE_OUTBOX = 'queue';
const STORE_CACHE = 'local_cache';
const STORE_DEAD = 'dead_jobs';

export const APP_VERSION = (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0');

export type JobKind = 'customer_order' | 'pos_sale' | 'online_order';

export type QueuedJobBase = {
  kind: JobKind;
  client_uuid: string;
  created_at: number;
  // v3 fields (optional for backward compat with v2 entries before flush)
  retry_count?: number;
  last_error?: string;
  last_attempt_at?: number;
  status?: 'pending' | 'failed';
  app_version?: string;
};

export type QueuedJob =
  | (QueuedJobBase & { kind: 'customer_order'; payload: any; items: any[] })
  | (QueuedJobBase & { kind: 'pos_sale'; payload: any; items: any[] })
  | (QueuedJobBase & { kind: 'online_order'; payload: any });

export type DeadJob = QueuedJob & {
  died_at: number;
  reason: 'max_retries' | 'stock_out' | 'version_mismatch' | 'permanent_error';
};

export type CacheEntry = {
  key: string;
  data: unknown;
  stored_at: number;
  last_synced_at: number;
};

const openConnections = new Set<IDBDatabase>();

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      return reject(e);
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'client_uuid' });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_DEAD)) {
        db.createObjectStore(STORE_DEAD, { keyPath: 'client_uuid' });
      }
    };
    req.onblocked = () => {
      for (const c of openConnections) { try { c.close(); } catch { /* ignore */ } }
      openConnections.clear();
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch { /* ignore */ }
        openConnections.delete(db);
      };
      db.onclose = () => { openConnections.delete(db); };
      openConnections.add(db);
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });

// ---------- Outbox API ----------

export const enqueue = async (job: QueuedJob) => {
  const db = await open();
  // Stamp v3 metadata on enqueue.
  const stamped: QueuedJob = {
    ...job,
    retry_count: job.retry_count ?? 0,
    status: job.status ?? 'pending',
    app_version: job.app_version ?? APP_VERSION,
  } as QueuedJob;
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).put(stamped);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }).finally(() => {
    try {
      if ('serviceWorker' in navigator && 'SyncManager' in window) {
        navigator.serviceWorker.ready.then((reg: any) =>
          reg.sync?.register('sync-offline-payloads').catch(() => undefined),
        ).catch(() => undefined);
      }
    } catch { /* ignore */ }
  });
};

export const listQueue = async (): Promise<QueuedJob[]> => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    const req = tx.objectStore(STORE_OUTBOX).getAll();
    req.onsuccess = () => resolve(req.result as QueuedJob[]);
    req.onerror = () => reject(req.error);
  });
};

export const dequeue = async (client_uuid: string) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(client_uuid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

/** Record a failed flush attempt without removing the job. */
export const markFailure = async (client_uuid: string, error: string) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    const store = tx.objectStore(STORE_OUTBOX);
    const getReq = store.get(client_uuid);
    getReq.onsuccess = () => {
      const job = getReq.result as QueuedJob | undefined;
      if (!job) return resolve();
      const updated: QueuedJob = {
        ...job,
        retry_count: (job.retry_count ?? 0) + 1,
        last_error: error.slice(0, 500),
        last_attempt_at: Date.now(),
        status: 'failed',
      } as QueuedJob;
      store.put(updated);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

/** Move a job from outbox to dead_jobs (UI-surfaced retry/discard). */
export const moveToDead = async (
  client_uuid: string,
  reason: DeadJob['reason'],
  error: string,
) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_OUTBOX, STORE_DEAD], 'readwrite');
    const outbox = tx.objectStore(STORE_OUTBOX);
    const dead = tx.objectStore(STORE_DEAD);
    const getReq = outbox.get(client_uuid);
    getReq.onsuccess = () => {
      const job = getReq.result as QueuedJob | undefined;
      if (job) {
        const deadJob: DeadJob = {
          ...job,
          last_error: error.slice(0, 500),
          died_at: Date.now(),
          reason,
        } as DeadJob;
        dead.put(deadJob);
        outbox.delete(client_uuid);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const listDeadJobs = async (): Promise<DeadJob[]> => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DEAD, 'readonly');
    const req = tx.objectStore(STORE_DEAD).getAll();
    req.onsuccess = () => resolve(req.result as DeadJob[]);
    req.onerror = () => reject(req.error);
  });
};

export const removeDeadJob = async (client_uuid: string) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_DEAD, 'readwrite');
    tx.objectStore(STORE_DEAD).delete(client_uuid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

/** Move dead job back to outbox for one more attempt. */
export const retryDeadJob = async (client_uuid: string) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_OUTBOX, STORE_DEAD], 'readwrite');
    const outbox = tx.objectStore(STORE_OUTBOX);
    const dead = tx.objectStore(STORE_DEAD);
    const getReq = dead.get(client_uuid);
    getReq.onsuccess = () => {
      const job = getReq.result as DeadJob | undefined;
      if (job) {
        const { died_at: _d, reason: _r, ...rest } = job;
        const revived: QueuedJob = {
          ...(rest as QueuedJob),
          retry_count: 0,
          status: 'pending',
          last_error: undefined,
        };
        outbox.put(revived);
        dead.delete(client_uuid);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const queueSize = async () => (await listQueue()).length;
export const deadJobCount = async () => (await listDeadJobs()).length;

// ---------- Local cache API ----------

const cacheGet = async <T = unknown>(key: string): Promise<CacheEntry & { data: T } | null> => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const req = tx.objectStore(STORE_CACHE).get(key);
    req.onsuccess = () => resolve((req.result as any) ?? null);
    req.onerror = () => reject(req.error);
  });
};

const cacheSet = async (key: string, data: unknown, last_synced_at = Date.now()) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    const entry: CacheEntry = { key, data, stored_at: Date.now(), last_synced_at };
    tx.objectStore(STORE_CACHE).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const cacheDelete = async (key: string) => {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

/** Iterate every cache entry and drop ones older than maxAgeMs that have been synced. */
export const cacheGCSafe = async (maxAgeMs: number) => {
  const db = await open();
  const cutoff = Date.now() - maxAgeMs;
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    const store = tx.objectStore(STORE_CACHE);
    const req = store.openCursor();
    let removed = 0;
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const entry = cursor.value as CacheEntry;
      // Safety: only delete entries that have been synced AND are older than cutoff.
      if (entry.last_synced_at && entry.last_synced_at < cutoff) {
        cursor.delete();
        removed++;
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve(removed);
    tx.onerror = () => reject(tx.error);
  });
};

/** Drop dead jobs older than maxAgeMs (default 30 days). */
export const deadJobGC = async (maxAgeMs = 30 * 24 * 60 * 60 * 1000) => {
  const db = await open();
  const cutoff = Date.now() - maxAgeMs;
  return new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE_DEAD, 'readwrite');
    const store = tx.objectStore(STORE_DEAD);
    const req = store.openCursor();
    let removed = 0;
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const job = cursor.value as DeadJob;
      if (job.died_at < cutoff) {
        cursor.delete();
        removed++;
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve(removed);
    tx.onerror = () => reject(tx.error);
  });
};

// Vite-injected build constant declaration.
declare const __APP_VERSION__: string;
