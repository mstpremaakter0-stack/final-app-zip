// Customer saved delivery addresses (no login).
export interface SavedAddress {
  id: string;
  label: string;    // Home, Office...
  name?: string;       // ক্রেতার নাম
  // Broken-down address fields for rider clarity
  house?: string;      // বাড়ি / হোল্ডিং
  road?: string;       // রোড নম্বর
  area?: string;       // এলাকা / মহল্লা
  thana?: string;      // থানা / উপজেলা
  district?: string;   // জেলা
  postcode?: string;   // পোস্টাল কোড
  landmark?: string;   // নিকটবর্তী চিহ্ন
  // Combined display address (auto-built from above, kept for backward compat)
  address: string;
  phone?: string;
  lat?: number;
  lng?: number;
  updatedAt?: number;
}

import { userKey } from '@/lib/userScope';
const BASE = 'flavor_saved_addresses';
const K = () => userKey(BASE);

export function getAddresses(): SavedAddress[] {
  try {
    const list: SavedAddress[] = JSON.parse(localStorage.getItem(K()) || '[]');
    return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch { return []; }
}
export function saveAddress(a: Omit<SavedAddress, 'id'> & { id?: string }): SavedAddress {
  const list = getAddresses();
  const sig = (x: Partial<SavedAddress>) =>
    [x.house, x.road, x.area, x.thana, x.district, x.postcode, x.phone].map((v) => (v || '').trim().toLowerCase()).join('|');
  const incomingSig = sig(a);
  const dupe = list.find((x) => sig(x) === incomingSig);
  const id = a.id || dupe?.id || crypto.randomUUID();
  const merged: SavedAddress = { ...(dupe || {}), ...a, id, updatedAt: Date.now() } as SavedAddress;
  const next = list.some((x) => x.id === id)
    ? list.map((x) => (x.id === id ? merged : x))
    : [merged, ...list];
  // Keep latest 5
  localStorage.setItem(K(), JSON.stringify(next.slice(0, 5)));
  return merged;
}
export function deleteAddress(id: string) {
  localStorage.setItem(K(), JSON.stringify(getAddresses().filter((a) => a.id !== id)));
}

/** Build a single human-readable string from broken-down fields. */
export function buildAddressString(a: Partial<SavedAddress>): string {
  const houseRoad = [a.house, a.road].map((x) => (x || '').trim()).filter(Boolean).join(', ');
  return [
    houseRoad,
    a.area,
    a.thana,
    a.district,
    a.postcode ? `পোস্ট: ${a.postcode}` : '',
    a.landmark ? `(${a.landmark})` : '',
  ]
    .map((x) => (x || '').trim())
    .filter(Boolean)
    .join(', ');
}
