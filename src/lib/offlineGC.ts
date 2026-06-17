// Boot-time housekeeping for IndexedDB stores.
// Runs once per page load (cheap, idempotent). UNSYNCED data is never touched.

import { cacheGCSafe, deadJobGC } from './offlineQueue';

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

let ran = false;

export const runOfflineGC = async () => {
  if (ran) return;
  ran = true;
  try {
    const [cacheRemoved, deadRemoved] = await Promise.all([
      cacheGCSafe(SEVEN_DAYS),
      deadJobGC(THIRTY_DAYS),
    ]);
    if (cacheRemoved || deadRemoved) {
      console.info('[offline-gc]', { cacheRemoved, deadRemoved });
    }
  } catch (e) {
    console.warn('[offline-gc] failed', e);
  }
};
