import { useEffect, useState, useRef } from 'react';
import { Outlet, NavLink, useNavigate, useOutletContext } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Home, History, Wallet, User } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useTrapBack } from '@/hooks/useTrapBack';

export type RiderProfile = {
  id: string; user_id: string; name: string; phone: string;
  is_online: boolean; max_concurrent: number;
  commission_per_order: number; total_cod_collected: number;
  total_earnings: number; total_deliveries: number;
  current_lat: number | null; current_lng: number | null;
  dark_mode?: boolean | null;
};

const RIDER_COLUMNS = 'id,user_id,name,phone,is_online,max_concurrent,commission_per_order,total_cod_collected,total_earnings,total_deliveries,current_lat,current_lng,dark_mode';

export default function RiderLayout() {
  useTrapBack();
  const nav = useNavigate();
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const watchId = useRef<number | null>(null);
  const lastPushed = useRef<number>(0);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { nav('/rider/login', { replace: true }); return; }
      const { data } = await supabase.from('riders').select(RIDER_COLUMNS).eq('user_id', session.user.id).maybeSingle();
      if (!data) { await supabase.auth.signOut(); nav('/rider/login', { replace: true }); return; }
      if (!mounted) return;
      setRider(data as any); setLoading(false);
      document.documentElement.classList.toggle('rider-dark', !!(data as any).dark_mode);
    };
    load();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) nav('/rider/login', { replace: true });
    });
    return () => {
      mounted = false; subscription.unsubscribe();
      document.documentElement.classList.remove('rider-dark');
    };
  }, [nav]);

  useEffect(() => {
    if (!rider?.is_online) {
      if (watchId.current != null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; }
      return;
    }
    if (!navigator.geolocation) return;

    const GPS_QUEUE_KEY = `flavor.rider.gps.pending.${rider.id}`;

    const flushPending = async () => {
      const raw = localStorage.getItem(GPS_QUEUE_KEY);
      if (!raw) return;
      try {
        const p = JSON.parse(raw);
        await supabase.from('riders').update({
          current_lat: p.lat, current_lng: p.lng, last_ping_at: p.ts,
        }).eq('id', rider.id);
        localStorage.removeItem(GPS_QUEUE_KEY);
      } catch {}
    };

    const onOnline = () => flushPending();
    window.addEventListener('online', onOnline);
    if (navigator.onLine) flushPending();

    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastPushed.current < 15_000) return;
        lastPushed.current = now;
        const { latitude, longitude } = pos.coords;
        const ts = new Date().toISOString();
        if (!navigator.onLine) {
          // queue latest only (overwrite)
          localStorage.setItem(GPS_QUEUE_KEY, JSON.stringify({ lat: latitude, lng: longitude, ts }));
          return;
        }
        try {
          const { error } = await supabase.from('riders').update({
            current_lat: latitude, current_lng: longitude, last_ping_at: ts,
          }).eq('id', rider.id);
          if (error) throw error;
        } catch {
          localStorage.setItem(GPS_QUEUE_KEY, JSON.stringify({ lat: latitude, lng: longitude, ts }));
        }
      },
      (err) => console.warn('geo err', err),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    return () => {
      window.removeEventListener('online', onOnline);
      if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    };
  }, [rider?.is_online, rider?.id]);


  const toggleOnline = async (v: boolean) => {
    if (!rider) return;
    if (v && !audioUnlocked) {
      try { const a = new Audio('/sounds/rider-alert.mp3'); a.volume = 0; await a.play(); setAudioUnlocked(true); } catch {}
    }
    if (v && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(async (pos) => {
        await supabase.from('riders').update({
          is_online: true, current_lat: pos.coords.latitude, current_lng: pos.coords.longitude,
          last_ping_at: new Date().toISOString(),
        }).eq('id', rider.id);
        setRider({ ...rider, is_online: true, current_lat: pos.coords.latitude, current_lng: pos.coords.longitude });
        toast.success('🟢 আপনি এখন online');
      }, () => toast.error('লোকেশন permission লাগবে'));
    } else {
      await supabase.from('riders').update({ is_online: false }).eq('id', rider.id);
      setRider({ ...rider, is_online: false });
      toast.info('🔴 Offline');
    }
  };

  if (loading || !rider) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-pink-50 flex items-center justify-center">
        <div className="text-pink-600 font-semibold animate-pulse">লোড হচ্ছে...</div>
      </div>
    );
  }

  const tabs = [
    { to: '/rider', icon: Home, label: 'হোম', end: true },
    { to: '/rider/history', icon: History, label: 'History' },
    { to: '/rider/earnings', icon: Wallet, label: 'আয়' },
    { to: '/rider/profile', icon: User, label: 'প্রোফাইল' },
  ];

  const initials = rider.name.split(' ').map(s => s[0]).slice(0,2).join('').toUpperCase();

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50 via-white to-white flex flex-col max-w-md mx-auto shadow-2xl">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-gradient-to-br from-[#D6246E] to-[#a01854] text-white px-5 pt-6 pb-8 rounded-b-3xl shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-white/20 backdrop-blur flex items-center justify-center font-bold text-base ring-2 ring-white/30">
              {initials}
            </div>
            <div>
              <div className="text-[11px] text-white/70 leading-tight">স্বাগতম</div>
              <div className="font-semibold text-sm leading-tight">{rider.name}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-white/15 backdrop-blur px-3 py-1.5 rounded-full">
            <span className={`w-2 h-2 rounded-full ${rider.is_online ? 'bg-green-300 animate-pulse' : 'bg-white/40'}`} />
            <span className="text-[11px] font-semibold">{rider.is_online ? 'Online' : 'Offline'}</span>
            <Switch checked={rider.is_online} onCheckedChange={toggleOnline} className="data-[state=checked]:bg-green-400 data-[state=unchecked]:bg-white/30" />
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto pb-24 -mt-4">
        <Outlet context={{ rider, refreshRider: async () => {
          const { data } = await supabase.from('riders').select(RIDER_COLUMNS).eq('id', rider.id).maybeSingle();
          if (data) setRider(data as any);
        } }} />
      </main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto bg-white/95 backdrop-blur border-t border-rose-100 grid grid-cols-4 z-30 px-2 py-2 rounded-t-2xl shadow-[0_-4px_20px_rgba(214,36,110,0.08)]">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 rounded-xl transition-all ${isActive ? 'text-[#D6246E] bg-rose-50' : 'text-zinc-400'}`}>
            {({ isActive }) => (
              <>
                <t.icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''} transition-transform`} />
                <span className="text-[10px] font-medium">{t.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function useRiderCtx() {
  return useOutletContext<{ rider: RiderProfile; refreshRider: () => Promise<void> }>();
}
