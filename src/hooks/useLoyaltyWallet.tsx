import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { normalizePhone } from '@/lib/phoneMask';

const KEY = 'flavor_loyalty_session';

interface Session { phone: string; pin: string }
interface WalletInfo { balance: number; total_earned: number; total_redeemed: number; welcome_discount_used?: boolean }

const read = (): Session | null => {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (s?.phone && s?.pin) return s;
    return null;
  } catch { return null; }
};

export const setLoyaltySession = (phone: string, pin: string) => {
  try { localStorage.setItem(KEY, JSON.stringify({ phone: normalizePhone(phone), pin })); } catch { /* ignore */ }
  window.dispatchEvent(new Event('flavor-loyalty-changed'));
};

export const clearLoyaltySession = () => {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event('flavor-loyalty-changed'));
};

export const getLoyaltySession = (): Session | null => read();

export const useLoyaltyWallet = () => {
  const [session, setSession] = useState<Session | null>(read);
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onChange = () => setSession(read());
    window.addEventListener('flavor-loyalty-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('flavor-loyalty-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const refresh = useCallback(async () => {
    const s = read();
    if (!s) { setInfo(null); return; }
    setLoading(true);
    const { data } = await supabase.rpc('loyalty_check_redeem', { _phone: s.phone, _pin: s.pin, _order_total: 1 } as any);
    setLoading(false);
    const r = data as { success: boolean; balance?: number; total_earned?: number; total_redeemed?: number; welcome_discount_used?: boolean; error?: string } | null;
    if (r?.success) {
      setInfo({ balance: r.balance ?? 0, total_earned: r.total_earned ?? 0, total_redeemed: r.total_redeemed ?? 0, welcome_discount_used: r.welcome_discount_used ?? false });
    } else if (r?.error === 'invalid_pin' || r?.error === 'no_wallet') {
      // session is stale → clear
      clearLoyaltySession();
      setInfo(null);
    }
  }, []);

  useEffect(() => { refresh(); }, [session?.phone, session?.pin, refresh]);

  return { session, info, loading, refresh, logout: clearLoyaltySession };
};
