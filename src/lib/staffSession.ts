// PIN-based staff session, persisted in localStorage. No Supabase auth.
const KEY = 'flavor_staff_session_v1';

export interface StaffSession {
  staff_id: string;
  pin: string;
  name: string;
  staff_role: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  primary_color?: string | null;
}

export const getStaffSession = (): StaffSession | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StaffSession) : null;
  } catch {
    return null;
  }
};

export const setStaffSession = (s: StaffSession) => {
  localStorage.setItem(KEY, JSON.stringify(s));
};

export const clearStaffSession = () => {
  localStorage.removeItem(KEY);
};
