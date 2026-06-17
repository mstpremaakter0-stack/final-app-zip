import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { LogOut, Phone, Percent, Layers, User as UserIcon, TrendingUp, CheckCircle2, AlertTriangle, Moon, Star, XCircle, Clock } from 'lucide-react';
import BadgeCard from '@/components/rider/BadgeCard';
import RiderPayoutAccountsCard from '@/components/rider/RiderPayoutAccountsCard';
import { toast } from 'sonner';

function daysUntil(d?: string | null) {
  if (!d) return null;
  const ms = new Date(d).getTime() - Date.now();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

export default function RiderProfile() {
  const { rider, refreshRider } = useRiderCtx();
  const nav = useNavigate();
  const logout = async () => { await supabase.auth.signOut(); nav('/rider/login', { replace: true }); };
  const initials = rider.name.split(' ').map((s: string) => s[0]).slice(0,2).join('').toUpperCase();

  const toggleDark = async (v: boolean) => {
    const { error } = await supabase.from('riders').update({ dark_mode: v }).eq('id', rider.id);
    if (error) return toast.error(error.message);
    document.documentElement.classList.toggle('rider-dark', v);
    await refreshRider();
    toast.success(v ? '🌙 Dark mode চালু' : '☀️ Light mode চালু');
  };

  // Performance stats: from last 30 days requests
  const { data: stats } = useQuery({
    queryKey: ['rider-stats', rider.id],
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const { data: reqs } = await supabase
        .from('rider_order_requests')
        .select('status')
        .eq('rider_id', rider.id)
        .gte('sent_at', since);
      const total = reqs?.length || 0;
      const accepted = reqs?.filter((r: any) => r.status === 'accepted').length || 0;
      const rejected = reqs?.filter((r: any) => r.status === 'rejected').length || 0;
      const expired = reqs?.filter((r: any) => r.status === 'expired' || r.status === 'pending').length || 0;
      return { total, accepted, rejected, expired,
        acceptanceRate: total ? Math.round((accepted / total) * 100) : 0 };
    },
  });

  const nidDays = daysUntil((rider as any).nid_expiry);
  const licDays = daysUntil((rider as any).license_expiry);
  const expiryAlerts = [
    nidDays != null && nidDays < 30 ? { label: 'NID', days: nidDays } : null,
    licDays != null && licDays < 30 ? { label: 'লাইসেন্স', days: licDays } : null,
  ].filter(Boolean) as { label: string; days: number }[];

  return (
    <div className="px-4 space-y-4 pb-4">
      <div className="relative z-10 bg-white rounded-3xl p-6 border border-rose-100 shadow-md text-center">
        <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#D6246E] to-[#a01854] text-white flex items-center justify-center text-2xl font-bold shadow-lg shadow-rose-200 ring-4 ring-white">
          {initials}
        </div>
        <div className="font-bold text-lg text-zinc-900 mt-3">{rider.name}</div>
        <div className="text-xs text-zinc-500 flex items-center gap-1 justify-center mt-0.5">
          <Phone className="w-3 h-3" /> {rider.phone}
        </div>
      </div>

      {/* Document expiry alert */}
      {expiryAlerts.map((a) => (
        <div key={a.label} className={`rounded-2xl p-3 border-2 flex items-center gap-3 ${a.days < 0 ? 'bg-red-50 border-red-300' : 'bg-amber-50 border-amber-300'}`}>
          <AlertTriangle className={`w-5 h-5 shrink-0 ${a.days < 0 ? 'text-red-600' : 'text-amber-600'}`} />
          <div className="text-sm">
            <div className={`font-bold ${a.days < 0 ? 'text-red-700' : 'text-amber-700'}`}>
              {a.label} {a.days < 0 ? 'মেয়াদ শেষ!' : `${a.days} দিনে শেষ হবে`}
            </div>
            <div className="text-[11px] text-zinc-600">Admin এর সাথে যোগাযোগ করে আপডেট করুন</div>
          </div>
        </div>
      ))}

      {/* Lifetime Rating */}
      <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-200 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide">আপনার রেটিং</div>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-3xl font-black text-amber-600">{Number((rider as any).rating ?? 5).toFixed(2)}</span>
              <span className="text-amber-500 text-lg">★</span>
            </div>
            <div className="text-[11px] text-amber-700/70 mt-0.5">{(rider as any).total_ratings ?? 0} রিভিউ</div>
          </div>
          <Star className="w-12 h-12 text-amber-400 fill-amber-300" />
        </div>
      </div>

      {/* Lifetime Performance stats */}
      <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="font-semibold text-sm text-zinc-800 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-[#D6246E]" /> লাইফটাইম পারফরম্যান্স
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-2xl font-black text-[#D6246E]">{stats?.acceptanceRate ?? 0}%</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Accept rate</div>
          </div>
          <div>
            <div className="text-2xl font-black text-green-600">{(rider as any).accepted_count ?? 0}</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Accepted</div>
          </div>
          <div>
            <div className="text-2xl font-black text-zinc-400">{((rider as any).rejected_count ?? 0) + ((rider as any).expired_count ?? 0)}</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Missed</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center mt-3 pt-3 border-t border-zinc-100">
          <div className="flex flex-col items-center">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 mb-1" />
            <div className="text-sm font-bold text-zinc-900">{rider.total_deliveries ?? 0}</div>
            <div className="text-[10px] text-zinc-500">ডেলিভারি</div>
          </div>
          <div className="flex flex-col items-center">
            <Clock className="w-4 h-4 text-orange-500 mb-1" />
            <div className="text-sm font-bold text-zinc-900">{(rider as any).late_count ?? 0}</div>
            <div className="text-[10px] text-zinc-500">দেরি</div>
          </div>
          <div className="flex flex-col items-center">
            <XCircle className="w-4 h-4 text-rose-500 mb-1" />
            <div className="text-sm font-bold text-zinc-900">{(rider as any).cancelled_count ?? 0}</div>
            <div className="text-[10px] text-zinc-500">ক্যান্সেল</div>
          </div>
        </div>
      </div>

      {/* Gamification badge */}
      <BadgeCard deliveries={rider.total_deliveries} />

      <RiderPayoutAccountsCard riderId={rider.id} />

      <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm divide-y divide-zinc-50">
        <Row icon={UserIcon} label="রাইডার ID" value={rider.id.slice(0,8)} />
        <Row icon={Percent} label="প্রতি অর্ডারে কমিশন" value={`৳${Number(rider.commission_per_order).toFixed(0)}`} />
        <Row icon={Layers} label="একসাথে সর্বোচ্চ অর্ডার" value={String(rider.max_concurrent)} />
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Moon className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="text-[11px] text-zinc-500">থিম</div>
            <div className="text-sm font-semibold text-zinc-900">Dark Mode</div>
          </div>
          <Switch checked={!!(rider as any).dark_mode} onCheckedChange={toggleDark} />
        </div>
      </div>

      <Button onClick={logout} variant="outline" className="w-full border-rose-200 text-[#D6246E] hover:bg-rose-50 rounded-2xl h-12">
        <LogOut className="w-4 h-4 mr-2" /> লগ আউট
      </Button>
    </div>
  );
}

function Row({ icon: Icon, label, value }: any) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#D6246E] flex items-center justify-center">
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1">
        <div className="text-[11px] text-zinc-500">{label}</div>
        <div className="text-sm font-semibold text-zinc-900">{value}</div>
      </div>
    </div>
  );
}
