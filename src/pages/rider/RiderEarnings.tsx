import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useState } from 'react';
import { Wallet, TrendingUp, Package, Clock, Send, FileDown, ArrowUpFromLine, ArrowDownToLine } from 'lucide-react';
import { downloadDailySettlementPdf } from '@/lib/riderSettlementPdf';
import { toast } from 'sonner';
import WithdrawRequestDialog from '@/components/rider/WithdrawRequestDialog';
import SettlementTrackingCard from '@/components/rider/SettlementTrackingCard';
import Leaderboard from '@/components/rider/Leaderboard';
import DayEndCashCard from '@/components/rider/DayEndCashCard';
import EarningsBreakdownChart from '@/components/rider/EarningsBreakdownChart';
import TargetStreakCard from '@/components/rider/TargetStreakCard';

export default function RiderEarnings() {
  const { rider } = useRiderCtx();
  const qc = useQueryClient();
  const [range, setRange] = useState<'today' | 'week' | 'month'>('today');
  const [settleOpen, setSettleOpen] = useState(false);

  const fromDate = () => {
    const d = new Date();
    if (range === 'today') d.setHours(0, 0, 0, 0);
    else if (range === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 30);
    return d.toISOString();
  };

  const { data: ledger = [] } = useQuery({
    queryKey: ['cod-ledger', rider.id, range],
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_cod_ledger')
        .select('*, online_orders(order_code, customer_name)')
        .eq('rider_id', rider.id)
        .gte('collected_at', fromDate())
        .order('collected_at', { ascending: false });
      return data || [];
    },
  });

  // Lifetime ledger totals — basis for all balances
  const { data: lifetime = { earning: 0, owed: 0 } } = useQuery({
    queryKey: ['cod-lifetime', rider.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_cod_ledger')
        .select('amount, earning, settled_at')
        .eq('rider_id', rider.id);
      const rows = data || [];
      let earning = 0, owed = 0;
      for (const r of rows as any[]) {
        earning += Number(r.earning) || 0;
        if (!r.settled_at) owed += (Number(r.amount) || 0) - (Number(r.earning) || 0);
      }
      return { earning, owed: Math.max(0, owed) };
    },
    refetchInterval: 30000,
  });

  // All settlement requests — used for both history + computing locked balances
  const { data: settlements = [] } = useQuery({
    queryKey: ['settlements', rider.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_settlement_requests')
        .select('id, rider_id, amount, method, account_info, status, rider_note, admin_note, requested_at, resolved_at, created_at, updated_at, accepted_terms, payout_account_id, proof_image_url, request_type')
        .eq('rider_id', rider.id)
        .order('requested_at', { ascending: false })
        .limit(50);
      return data || [];
    },
    refetchInterval: 30_000,
  });

  // Withdraw lifetime → amounts already taken out of income balance
  // Pending/approved → locked (in process); completed → finally deducted.
  // Both should be subtracted from available income to prevent double-withdraw.
  const lockedWithdraw = settlements
    .filter((s: any) => s.request_type === 'income_withdraw' && ['pending', 'approved', 'completed'].includes(s.status))
    .reduce((sum: number, s: any) => sum + Number(s.amount || 0), 0);

  // Pending COD deposit requests → locked from the owed balance (in process)
  const lockedDeposit = settlements
    .filter((s: any) => s.request_type === 'cod_deposit' && ['pending', 'approved'].includes(s.status))
    .reduce((sum: number, s: any) => sum + Number(s.amount || 0), 0);

  // Final balances — what the rider can actually act on
  const availableIncome = Math.max(0, lifetime.earning - lockedWithdraw);
  const owedToCompany = Math.max(0, lifetime.owed - lockedDeposit);

  // Range stats (read-only display)
  const totalCod = ledger.reduce((s: number, r: any) => s + Number(r.amount), 0);
  const totalEarn = ledger.reduce((s: number, r: any) => s + Number(r.earning), 0);
  const totalOwedRange = ledger.reduce((s: number, r: any) => s + (Number(r.amount) - Number(r.earning)), 0);

  // In-process counters for visible chips
  const inProcessDeposit = settlements.filter((s: any) => s.request_type === 'cod_deposit' && s.status === 'pending').length;
  const inProcessWithdraw = settlements.filter((s: any) => s.request_type === 'income_withdraw' && s.status === 'pending').length;

  return (
    <div className="px-4 space-y-4 pb-4">
      {/* Hero — total lifetime income */}
      <div className="relative z-10 bg-gradient-to-br from-[#D6246E] to-[#7c1140] text-white rounded-3xl p-5 shadow-xl shadow-rose-200 overflow-hidden">
        <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
        <div className="absolute -right-4 bottom-0 w-20 h-20 rounded-full bg-white/5" />
        <div className="relative">
          <div className="flex items-center gap-2 text-white/80 text-xs">
            <Wallet className="w-3.5 h-3.5" /> মোট আয় (lifetime)
          </div>
          <div className="text-4xl font-bold mt-1">৳{lifetime.earning.toFixed(0)}</div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="bg-white/10 rounded-xl p-2">
              <div className="text-[10px] text-white/70">তুলেছেন</div>
              <div className="font-bold text-sm">৳{lockedWithdraw.toFixed(0)}</div>
            </div>
            <div className="bg-white/10 rounded-xl p-2">
              <div className="text-[10px] text-white/70">Available</div>
              <div className="font-bold text-sm">৳{availableIncome.toFixed(0)}</div>
            </div>
          </div>
        </div>
      </div>

      <DayEndCashCard riderId={rider.id} />
      <SettlementTrackingCard riderId={rider.id} />

      {/* Unified Settlement Card */}
      <div className="bg-white rounded-2xl border-2 border-[#D6246E]/20 p-4 shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-bold text-base text-zinc-900">💳 Settlement</div>
          {(inProcessDeposit + inProcessWithdraw) > 0 && (
            <Badge className="bg-amber-500 hover:bg-amber-600 text-[10px]">
              ⏳ {inProcessDeposit + inProcessWithdraw} processing
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border-2 border-amber-200 bg-amber-50/60 p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <ArrowUpFromLine className="w-3.5 h-3.5 text-amber-700" />
              <div className="text-[10px] font-semibold text-amber-800">COD জমা দিতে হবে</div>
            </div>
            <div className="text-xl font-black text-amber-700">৳{owedToCompany.toFixed(0)}</div>
            {lockedDeposit > 0 && (
              <div className="text-[9px] text-amber-600 mt-0.5">৳{lockedDeposit.toFixed(0)} processing</div>
            )}
          </div>
          <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex items-center gap-1.5 mb-1">
              <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-700" />
              <div className="text-[10px] font-semibold text-emerald-800">তুলতে পারবেন</div>
            </div>
            <div className="text-xl font-black text-emerald-700">৳{availableIncome.toFixed(0)}</div>
            <div className="text-[9px] text-emerald-600 mt-0.5">আপনার আয়</div>
          </div>
        </div>

        <Button
          onClick={() => setSettleOpen(true)}
          disabled={owedToCompany <= 0 && availableIncome <= 0}
          className="w-full bg-[#D6246E] hover:bg-[#a01854] rounded-xl h-11"
        >
          <Send className="w-4 h-4 mr-2" /> Settlement Request পাঠান
        </Button>
        <p className="text-[10px] text-zinc-500 text-center -mt-1">
          COD জমা বা Income Withdraw — একই বাটনে
        </p>

        <Button
          variant="outline"
          className="w-full rounded-xl border-zinc-200"
          onClick={async () => {
            const start = new Date(); start.setHours(0, 0, 0, 0);
            const end = new Date(); end.setHours(23, 59, 59, 999);
            const [{ data: ord }, { data: led }] = await Promise.all([
              supabase
                .from('online_orders')
                .select('id, order_code, customer_name, total, payment_method, status, distance_km, delivered_at, cancelled_at, created_at')
                .eq('rider_id', rider.id)
                .gte('created_at', start.toISOString())
                .lte('created_at', end.toISOString())
                .order('created_at', { ascending: true }),
              supabase
                .from('rider_cod_ledger')
                .select('online_order_id, amount, earning')
                .eq('rider_id', rider.id)
                .gte('collected_at', start.toISOString())
                .lte('collected_at', end.toISOString()),
            ]);
            const orders = (ord || []) as any[];
            if (orders.length === 0) { toast.error('আজকে কোনো ডেলিভারি নেই'); return; }
            downloadDailySettlementPdf({
              riderName: rider.name || 'Rider',
              riderPhone: rider.phone,
              date: new Date(),
              orders,
              ledger: (led || []) as any[],
            });
            toast.success('PDF download হয়েছে');
          }}
        >
          <FileDown className="w-4 h-4 mr-2" /> Daily Settlement PDF
        </Button>
      </div>

      <TargetStreakCard riderId={rider.id} />

      <Tabs value={range} onValueChange={(v) => setRange(v as any)}>
        <TabsList className="grid grid-cols-3 bg-white border border-zinc-100 p-1 rounded-2xl w-full h-auto shadow-sm">
          <TabsTrigger value="today" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">আজ</TabsTrigger>
          <TabsTrigger value="week" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">সপ্তাহ</TabsTrigger>
          <TabsTrigger value="month" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">মাস</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-4 gap-2">
        <MiniStat icon={Package} label="ডেলিভারি" value={ledger.length} tone="blue" />
        <MiniStat icon={TrendingUp} label="COD" value={`৳${totalCod.toFixed(0)}`} tone="green" />
        <MiniStat icon={Clock} label="আয়" value={`৳${totalEarn.toFixed(0)}`} tone="amber" />
        <MiniStat icon={Wallet} label="বকেয়া" value={`৳${totalOwedRange.toFixed(0)}`} tone="rose" />
      </div>

      <EarningsBreakdownChart riderId={rider.id} range={range} />

      <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between">
          <div className="font-semibold text-sm text-zinc-800">সাম্প্রতিক COD</div>
          <div className="text-[11px] text-zinc-400">{ledger.length} টি</div>
        </div>
        {ledger.length === 0 ? (
          <div className="p-8 text-center">
            <div className="text-3xl mb-2">💸</div>
            <div className="text-xs text-zinc-500">কোনো রেকর্ড নেই</div>
          </div>
        ) : (
          <div className="divide-y divide-zinc-50">
            {ledger.map((r: any) => (
              <div key={r.id} className="flex justify-between items-center px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${r.settled_at ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'}`}>
                    {r.settled_at ? '✓' : '⏳'}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-zinc-900 truncate">#{r.online_orders?.order_code}</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {r.online_orders?.customer_name} · {new Date(r.collected_at).toLocaleDateString('bn-BD')}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm text-zinc-900">৳{Number(r.amount).toFixed(0)}</div>
                  <div className="text-[10px] text-[#D6246E] font-semibold">কমিশন +৳{Number(r.earning).toFixed(0)}</div>
                  <div className="text-[10px] text-amber-700 font-semibold">বকেয়া ৳{(Number(r.amount) - Number(r.earning)).toFixed(0)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Settlement history with type tag */}
      {settlements.length > 0 && (
        <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 font-semibold text-sm text-zinc-800">
            Settlement History
          </div>
          <div className="divide-y divide-zinc-50">
            {settlements.slice(0, 15).map((s: any) => {
              const isDeposit = s.request_type === 'cod_deposit';
              return (
                <div key={s.id} className="px-4 py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isDeposit ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {isDeposit ? <ArrowUpFromLine className="w-2.5 h-2.5" /> : <ArrowDownToLine className="w-2.5 h-2.5" />}
                        {isDeposit ? 'COD জমা' : 'Withdraw'}
                      </span>
                      <span className="font-bold text-sm text-zinc-900">৳{Number(s.amount).toFixed(0)}</span>
                      <span className="text-[10px] text-zinc-500 capitalize">{s.method}</span>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{new Date(s.requested_at).toLocaleString('bn-BD')}</div>
                    {s.admin_note && (
                      <div className="text-[10px] text-blue-700 bg-blue-50 rounded px-1.5 py-0.5 mt-1 inline-block">
                        📝 {s.admin_note}
                      </div>
                    )}
                  </div>
                  <Badge
                    variant={s.status === 'completed' || s.status === 'approved' ? 'default' : s.status === 'rejected' ? 'destructive' : 'secondary'}
                    className="text-[10px] shrink-0"
                  >
                    {s.status === 'pending' ? '⏳ Pending'
                      : s.status === 'approved' ? '✓ Approved'
                      : s.status === 'completed' ? '✅ Completed'
                      : '✖ Rejected'}
                  </Badge>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Leaderboard currentRiderId={rider.id} range="week" />

      <WithdrawRequestDialog
        riderId={rider.id}
        pendingAmount={owedToCompany}
        earnedAvailable={availableIncome}
        open={settleOpen}
        onOpenChange={setSettleOpen}
        onSubmitted={() => {
          qc.invalidateQueries({ queryKey: ['settlements', rider.id] });
          qc.invalidateQueries({ queryKey: ['settlement-tracking', rider.id] });
          qc.invalidateQueries({ queryKey: ['cod-lifetime', rider.id] });
        }}
      />
    </div>
  );
}

function MiniStat({ icon: Icon, label, value, tone }: any) {
  const tones: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
  };
  return (
    <div className="bg-white rounded-2xl p-3 border border-zinc-100 shadow-sm">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center mb-1.5 ${tones[tone]}`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="text-[10px] text-zinc-500">{label}</div>
      <div className="font-bold text-sm text-zinc-900">{value}</div>
    </div>
  );
}
