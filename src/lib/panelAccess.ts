// Determines which panel(s) a given Supabase auth user belongs to.
// Used to keep panel logins segregated: rider email only works in /rider,
// owner/agent email only in /entry, customer email only in /order.
import { supabase } from '@/integrations/supabase/client';

export type PanelRole = 'rider' | 'entry' | 'customer';

export interface PanelAccess {
  isRider: boolean;
  isEntry: boolean; // entry_users row OR restaurant owner
  isOwner: boolean;
}

export async function getPanelAccess(userId: string): Promise<PanelAccess> {
  const [riderRes, entryRes, ownerRes] = await Promise.all([
    supabase.from('riders').select('id').eq('user_id', userId).maybeSingle(),
    supabase.from('entry_users').select('id, source').eq('user_id', userId).maybeSingle(),
    supabase.from('restaurants').select('id').eq('owner_id', userId).maybeSingle(),
  ]);
  return {
    isRider: !!riderRes.data,
    isEntry: !!entryRes.data || !!ownerRes.data,
    isOwner: !!ownerRes.data,
  };
}

export function panelDeniedMessage(
  target: PanelRole,
  access: PanelAccess,
  authEmail?: string | null,
): string | null {
  const aliasMatch = (authEmail || '').toLowerCase().match(/\+(online|rider|entry)@/);
  const alias = aliasMatch?.[1];

  if (target === 'rider') {
    if (alias === 'rider' || access.isRider) return null;
    if (alias && alias !== 'rider') return null; // aliased to another app — different account, allow rider signup flow
    if (access.isEntry) return 'এই ইমেইল owner/agent panel-এর — Rider panel-এ লগইন করা যাবে না।';
    return 'এই ইমেইল rider হিসেবে নিবন্ধিত নয়।';
  }
  if (target === 'entry') {
    if (alias === 'entry' || access.isEntry) return null;
    if (alias && alias !== 'entry') return 'এই ইমেইল অন্য panel-এর — Entry/Owner-এ আলাদা অ্যাকাউন্ট তৈরি করুন।';
    if (access.isRider && !access.isEntry) return 'এই ইমেইল Rider panel-এর — Owner/Entry panel-এ লগইন করা যাবে না।';
    return 'এই ইমেইল Entry/Owner অ্যাকাউন্ট নয়।';
  }
  // customer / online hub — with aliasing, an `+online` auth user is always allowed
  if (alias === 'online') return null;
  if (alias && alias !== 'online') return 'This email belongs to another panel. Please tap "Sign Up" to create a separate Online Hub account with the same email.';
  // No alias = legacy account. Allow only if not exclusively a rider/owner.
  if (access.isRider && !access.isEntry) return 'This email is registered as a Rider. Please tap "Sign Up" to create a separate Online Hub account with the same email.';
  if (access.isEntry && !access.isRider && access.isOwner) return 'This email is registered as Owner/Agent. Please tap "Sign Up" to create a separate Online Hub account with the same email.';
  return null;
}
