import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { ShieldAlert, Trophy, AlertTriangle, CheckCircle2, MapPin, Phone, Camera, Zap } from 'lucide-react';

const TIER_COLOR: Record<string, string> = {
  Diamond: 'bg-indigo-100 text-indigo-700',
  Gold: 'bg-amber-100 text-amber-700',
  Silver: 'bg-zinc-200 text-zinc-700',
  Bronze: 'bg-orange-100 text-orange-700',
};

const SEVERITY: Record<string, string> = {
  low: 'bg-blue-100 text-blue-700',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-red-100 text-red-700',
  critical: 'bg-red-200 text-red-900',
};

const ALERT_ICON: Record<string, any> = {
  gps_distance: MapPin,
  impossible_speed: Zap,
  otp_failure: ShieldAlert,
  missing_photo: Camera,
  pattern_abuse: AlertTriangle,
};

export default function AdminRiderScoreFraud() {
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Trophy className="h-6 w-6 text-[#D6246E]" />
        <div>
          <h1 className="text-xl font-bold">Rider Score & Fraud Monitor</h1>
          <p className="text-xs text-muted-foreground">
            Score-based tier system + fake delivery / GPS / OTP fraud alerts
          </p>
        </div>
      </div>

      <Tabs defaultValue="scores">
        <TabsList className="grid grid-cols-3 max-w-md">
          <TabsTrigger value="scores"><Trophy className="w-4 h-4 mr-1" /> Scores</TabsTrigger>
          <TabsTrigger value="fraud"><ShieldAlert className="w-4 h-4 mr-1" /> Fraud</TabsTrigger>
          <TabsTrigger value="auto"><AlertTriangle className="w-4 h-4 mr-1" /> Auto-Action</TabsTrigger>
        </TabsList>

        <TabsContent value="scores" className="mt-4"><ScoresTab /></TabsContent>
        <TabsContent value="fraud" className="mt-4"><FraudTab /></TabsContent>
        <TabsContent value="auto" className="mt-4"><AutoActionTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ────── Scores Tab ────── */
function ScoresTab() {
  const [sort, setSort] = useState<'score_desc' | 'score_asc'>('score_desc');

  const { data: riders = [], isLoading } = useQuery({
    queryKey: ['admin-rider-scores', sort],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('riders')
        .select('id, name, phone, score, tier, auto_status, on_time_count, late_count, complaints_count, total_deliveries, rating')
        .order('score', { ascending: sort === 'score_asc' })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
  });

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm">All Riders ({riders.length})</h3>
          <div className="flex gap-1">
            <Button size="sm" variant={sort === 'score_desc' ? 'default' : 'outline'} onClick={() => setSort('score_desc')}>
              Top
            </Button>
            <Button size="sm" variant={sort === 'score_asc' ? 'default' : 'outline'} onClick={() => setSort('score_asc')}>
              Bottom
            </Button>
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-center text-muted-foreground py-8">লোড হচ্ছে...</p>
        ) : riders.length === 0 ? (
          <p className="text-sm text-center text-muted-foreground py-8">কোনো rider নেই</p>
        ) : (
          <div className="space-y-2">
            {riders.map((r: any) => (
              <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#D6246E] to-orange-500 text-white font-bold flex items-center justify-center text-lg">
                  {Number(r.score ?? 0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm truncate">{r.name}</p>
                    <Badge className={TIER_COLOR[r.tier] || TIER_COLOR.Bronze} variant="secondary">
                      {r.tier || 'Bronze'}
                    </Badge>
                    {r.auto_status && r.auto_status !== 'active' && (
                      <Badge variant="destructive" className="text-[10px]">{r.auto_status}</Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">{r.phone}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Deliv: {r.total_deliveries} · On-time: {r.on_time_count || 0} · Late: {r.late_count || 0} · Complaint: {r.complaints_count || 0} · ⭐{Number(r.rating || 0).toFixed(1)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ────── Fraud Tab ────── */
function FraudTab() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'unresolved' | 'all'>('unresolved');

  const { data: alerts = [], isLoading } = useQuery({
    queryKey: ['admin-fraud-alerts', filter],
    refetchInterval: 30_000,
    queryFn: async () => {
      let q = (supabase as any)
        .from('fraud_alerts')
        .select('*, riders(name, phone), online_orders(order_code)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (filter === 'unresolved') q = q.eq('resolved', false);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  const resolve = async (id: string) => {
    const { error } = await (supabase as any)
      .from('fraud_alerts')
      .update({ resolved: true, resolved_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Resolved');
    qc.invalidateQueries({ queryKey: ['admin-fraud-alerts'] });
  };

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm">Fraud Alerts ({alerts.length})</h3>
          <div className="flex gap-1">
            <Button size="sm" variant={filter === 'unresolved' ? 'default' : 'outline'} onClick={() => setFilter('unresolved')}>
              Unresolved
            </Button>
            <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>
              All
            </Button>
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-center text-muted-foreground py-8">লোড হচ্ছে...</p>
        ) : alerts.length === 0 ? (
          <div className="text-center py-10">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500 mb-2" />
            <p className="text-sm text-muted-foreground">কোনো fraud alert নেই</p>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((a: any) => {
              const Icon = ALERT_ICON[a.alert_type] || AlertTriangle;
              return (
                <div key={a.id} className={`p-3 rounded-xl border ${a.resolved ? 'bg-zinc-50 border-zinc-200 opacity-70' : 'bg-card border-border'}`}>
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${SEVERITY[a.severity] || SEVERITY.medium}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{a.alert_type.replace(/_/g, ' ')}</p>
                        <Badge className={SEVERITY[a.severity]} variant="secondary">{a.severity}</Badge>
                        {a.resolved && <Badge variant="outline" className="text-[10px]">resolved</Badge>}
                      </div>
                      {a.riders && (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {a.riders.name} · {a.riders.phone}
                        </p>
                      )}
                      {a.online_orders?.order_code && (
                        <p className="text-[11px] text-muted-foreground">Order: {a.online_orders.order_code}</p>
                      )}
                      {a.details && Object.keys(a.details).length > 0 && (
                        <pre className="text-[10px] bg-zinc-50 rounded p-1.5 mt-1 overflow-x-auto">
                          {JSON.stringify(a.details, null, 2)}
                        </pre>
                      )}
                      <p className="text-[10px] text-muted-foreground mt-1">{new Date(a.created_at).toLocaleString('bn-BD')}</p>
                    </div>
                    {!a.resolved && (
                      <Button size="sm" variant="outline" onClick={() => resolve(a.id)}>Resolve</Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ────── Auto-Action Tab ────── */
function AutoActionTab() {
  const { data: blocked = [] } = useQuery({
    queryKey: ['admin-auto-blocked'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('riders')
        .select('id, name, phone, score, tier, auto_status, complaints_count, late_count, no_show_count')
        .in('auto_status', ['warning', 'suspended', 'banned'])
        .order('score', { ascending: true })
        .limit(100);
      return data || [];
    },
  });

  const statusColor: Record<string, string> = {
    warning: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    suspended: 'bg-red-100 text-red-700 border-red-300',
    banned: 'bg-red-200 text-red-900 border-red-400',
  };

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <h3 className="font-semibold text-sm mb-3">Auto-Action Riders ({blocked.length})</h3>
        <p className="text-[11px] text-muted-foreground mb-3">
          Score &lt;60 → Warning · &lt;40 → Suspended · &lt;20 → Banned
        </p>

        {blocked.length === 0 ? (
          <div className="text-center py-10">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500 mb-2" />
            <p className="text-sm text-muted-foreground">সব rider safe zone-এ আছে</p>
          </div>
        ) : (
          <div className="space-y-2">
            {blocked.map((r: any) => (
              <div key={r.id} className={`flex items-center gap-3 p-3 rounded-xl border ${statusColor[r.auto_status] || ''}`}>
                <div className="w-10 h-10 rounded-xl bg-white font-bold flex items-center justify-center">
                  {Number(r.score ?? 0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm">{r.name}</p>
                    <Badge variant="outline" className="text-[10px] uppercase">{r.auto_status}</Badge>
                  </div>
                  <p className="text-[11px]">{r.phone}</p>
                  <p className="text-[11px]">
                    Complaints: {r.complaints_count} · Late: {r.late_count} · No-show: {r.no_show_count || 0}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
