// Per-user localStorage namespacing so each Online Hub account has its own
// coupons / check-in / wallet / favorites / order history / addresses.
//
// New signup → fresh state (no legacy keys for that uid).
// Returning user → on first login we migrate their legacy un-prefixed keys
// into their uid namespace, then clear the guest/legacy keys so the next
// guest session on this device starts clean.
import { supabase } from '@/integrations/supabase/client';

const CACHE_KEY = '__flavor_current_uid';
let currentUid: string | null = null;

try { currentUid = localStorage.getItem(CACHE_KEY); } catch { /* ignore */ }

const SCOPED_BASES = [
  'flavor_coupon_wallet',
  'flavor_active_coupon',
  'flavor_checkin',
  'flavor_used_coupon_codes',
  'flavor_recent_orders',
  'online_fav_restaurants',
  'flavor_customer_memory_v1',
  'flavor_customer_account',
  'flavor_customer_phone',
  'flavor_cart',
  'flavor_addresses_cache',
  'flavor_saved_addresses',
];

function migrateLegacyToUser(uid: string) {
  for (const base of SCOPED_BASES) {
    const userK = `${base}::u:${uid}`;
    const guestK = `${base}::guest`;
    try {
      const legacy = localStorage.getItem(base);
      if (legacy && !localStorage.getItem(userK)) {
        localStorage.setItem(userK, legacy);
      }
      // Clear shared/legacy data so the next guest session is fresh
      // and a different uid doesn't inherit it.
      localStorage.removeItem(guestK);
      localStorage.removeItem(base);
    } catch { /* ignore */ }
  }
}

function clearGuestNamespace() {
  for (const base of SCOPED_BASES) {
    try { localStorage.removeItem(`${base}::guest`); } catch { /* ignore */ }
  }
}

function setUid(uid: string | null) {
  const prev = currentUid;
  currentUid = uid;
  try {
    if (uid) localStorage.setItem(CACHE_KEY, uid);
    else localStorage.removeItem(CACHE_KEY);
  } catch { /* ignore */ }
  if (uid && prev !== uid) migrateLegacyToUser(uid);
  if (!uid && prev) clearGuestNamespace();
}

// Initialize from current session and subscribe to changes.
supabase.auth.getSession().then(({ data }) => {
  setUid(data.session?.user?.id || currentUid);
}).catch(() => { /* ignore */ });

supabase.auth.onAuthStateChange((_event, session) => {
  setUid(session?.user?.id || null);
});

export function getCurrentUid(): string | null {
  return currentUid;
}

export function userKey(base: string): string {
  return currentUid ? `${base}::u:${currentUid}` : `${base}::guest`;
}
