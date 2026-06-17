// Browser-unique device ID for QR customers (no login needed).
// Persists in localStorage; same device = same identity across visits.

const KEY = 'flavor_device_id';

export const getDeviceId = (): string => {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      // crypto.randomUUID is widely supported, fallback for very old browsers
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // localStorage unavailable (private mode) — generate ephemeral
    return `eph_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }
};
