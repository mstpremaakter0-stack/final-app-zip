// IndexedDB-backed persister for React Query.
// Makes every useQuery in the app offline-first (Facebook-style):
// - On app boot: cached query results are restored instantly from IndexedDB.
// - When online: queries refetch in the background, UI updates seamlessly.
// - When offline: user still sees the last-known data, no spinners, no errors.
//
// Storage uses idb-keyval (single key, async). Survives reloads and tab close.
import { get, set, del } from 'idb-keyval';
import { PersistedClient, Persister } from '@tanstack/react-query-persist-client';

const IDB_KEY = 'flavor-rq-cache-v1';

export function createIDBPersister(idbKey: IDBValidKey = IDB_KEY): Persister {
  return {
    persistClient: async (client: PersistedClient) => {
      try { await set(idbKey, client); } catch { /* quota / private mode */ }
    },
    restoreClient: async () => {
      try { return (await get<PersistedClient>(idbKey)) ?? undefined; } catch { return undefined; }
    },
    removeClient: async () => {
      try { await del(idbKey); } catch { /* ignore */ }
    },
  };
}
