import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { AlertTriangle, Calendar as CalIcon, DollarSign, MessageSquareWarning, Siren, MapPin, Coins } from 'lucide-react';
import AdjustEarningsDialog from '@/components/admin/AdjustEarningsDialog';
import { signProofUrl } from '@/hooks/usePayoutAccounts';

const ISSUE_LABEL: Record<string, string> = {
  customer_unreachable: '📞 কাস্টমার পাচ্ছি না',
  wrong_address: '📍 ঠিকানা ভুল',
  food_damaged: '🍔 খাবার নষ্ট',
  payment_refused: '💸 Payment refuse',
  accident: '🚨 দুর্ঘটনা',
  restaurant_issue: '🏪 রেস্তোরাঁ',
  other: '❓ অন্যান্য',
};

export default function AdminRiderManagement() {
  return (
    <div className="p-4 max-w-6xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Rider Management</h1>
      <Tabs defaultValue="sos">
        <TabsList className="grid grid-cols-4 w-full max-w-xl">
          <TabsTrigger value="sos"><Siren className="w-4 h-4 mr-1" /> SOS</TabsTrigger>
          <TabsTrigger value="settlements"><DollarSign className="w-4 h-4 mr-1" /> Settlements</TabsTrigger>
          <TabsTrigger value="issues"><MessageSquareWarning className="w-4 h-4 mr-1" /> Issues</TabsTrigger>
          <TabsTrigger value="riders"><CalIcon className="w-4 h-4 mr-1" /> Riders</TabsTrigger>
        </TabsList>
        <TabsContent value="sos" className="mt-4"><SOSTab /></TabsContent>
        <TabsContent value="settlements" className="mt-4"><SettlementsTab /></TabsContent>
        <TabsContent value="issues" className="mt-4"><IssuesTab /></TabsContent>
        <TabsContent value="riders" className="mt-4"><RidersTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ───────── SOS ───────── */
function SOSTab() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [editing, setEditing] = useState<any>(null);
  const [adminNote, setAdminNote] = useState('');

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-sos', filter],
    queryFn: async () => {
      let q = supabase
        .from('rider_sos_alerts')
        .select('*, riders(name, phone), online_orders(order_code)')
        .order('created_at', { ascending: false });
      if (filter === 'active') q = q.eq('status', 'active');
      const { data } = await q.limit(100);
      return data || [];
    },
    refetchInterval: 30_000,
  });

  const resolve = async (status: 'resolved' | 'dismissed') => {
    if (!editing) return;
    const { error } = await supabase.from('rider_sos_alerts').update({
      status,
      admin_note: adminNote.trim() || null,
      resolved_at: new Date().toISOString(),
    }).eq('id', editing.id);
    if (error) return toast.error(error.message);
    toast.success('✅ Updated');
    setEditing(null); setAdminNote('');
    qc.invalidateQueries({ queryKey: ['admin-sos'] });
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button size="sm" variant={filter === 'active' ? 'default' : 'outline'} onClick={() => setFilter('active')}>Active</Button>
        <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All</Button>
      </div>
      {rows.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">কোনো SOS alert নেই 🙏</CardContent></Card>}
      {rows.map((r: any) => (
        <Card key={r.id} className={r.status === 'active' ? 'border-red-400 border-2 animate-pulse' : ''}>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Siren className={`w-5 h-5 ${r.status === 'active' ? 'text-red-600' : 'text-zinc-400'}`} />
                  <div className="font-bold text-sm">{r.riders?.name}</div>
                  <span className="text-xs text-muted-foreground">{r.riders?.phone}</span>
                </div>
                {r.online_orders && <div className="text-xs text-muted-foreground">Order #{r.online_orders.order_code}</div>}
                {r.note && <p className="text-sm bg-red-50 p-2 rounded mt-2">"{r.note}"</p>}
                {r.lat && r.lng && (
                  <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer"
                    className="text-xs text-blue-600 underline flex items-center gap-1 mt-1">
                    <MapPin className="w-3 h-3" /> Google Maps এ দেখুন ({Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)})
                  </a>
                )}
                <div className="text-[11px] text-muted-foreground mt-1">{new Date(r.created_at).toLocaleString('bn-BD')}</div>
              </div>
              <Badge variant={r.status === 'active' ? 'destructive' : r.status === 'resolved' ? 'default' : 'secondary'}>{r.status}</Badge>
            </div>
            {r.admin_note && <p className="text-xs text-blue-700 italic">Admin: {r.admin_note}</p>}
            {r.status === 'active' && (
              <div className="flex justify-end">
                <Button size="sm" onClick={() => { setEditing(r); setAdminNote(''); }} className="bg-red-600 hover:bg-red-700">
                  Respond
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>SOS Response</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="text-sm"><strong>{editing.riders?.name}</strong> · {editing.riders?.phone}</div>
              <div>
                <Label className="text-xs">Admin Note</Label>
                <Textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} rows={3} maxLength={500} />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="secondary" onClick={() => resolve('dismissed')}>Dismiss</Button>
            <Button onClick={() => resolve('resolved')} className="bg-green-600 hover:bg-green-700">Resolved</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ───────── Settlements ───────── */
function SettlementsTab() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [editing, setEditing] = useState<any>(null);
  const [adminNote, setAdminNote] = useState('');

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-settlements', filter],
    queryFn: async () => {
      let q = supabase
        .from('rider_settlement_requests')
        .select('*, riders(name, phone)')
        .order('requested_at', { ascending: false });
      if (filter === 'pending') q = q.eq('status', 'pending');
      const { data } = await q.limit(100);
      return data || [];
    },
  });

  const setStatus = async (status: 'approved' | 'rejected' | 'completed') => {
    if (!editing) return;
    const { error } = await supabase.from('rider_settlement_requests').update({
      status,
      admin_note: adminNote.trim() || null,
      resolved_at: new Date().toISOString(),
    }).eq('id', editing.id);
    if (error) return toast.error(error.message);

    // Only settle COD ledger when admin marks a COD-deposit as completed.
    // Income-withdraw completion does NOT touch the ledger.
    if (status === 'completed' && (editing.request_type === 'cod_deposit' || editing.method === 'cash')) {
      await supabase.from('rider_cod_ledger').update({
        settled_at: new Date().toISOString(),
      }).eq('rider_id', editing.rider_id).is('settled_at', null);
    }

    toast.success('✅ Updated');
    setEditing(null);
    setAdminNote('');
    qc.invalidateQueries({ queryKey: ['admin-settlements'] });
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button size="sm" variant={filter === 'pending' ? 'default' : 'outline'} onClick={() => setFilter('pending')}>Pending</Button>
        <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All</Button>
      </div>
      {rows.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">কোনো request নেই</CardContent></Card>}
      {rows.map((r: any) => {
        const isDeposit = r.request_type === 'cod_deposit' || (r.request_type == null && r.method === 'cash');
        return (
          <Card key={r.id} className={isDeposit ? 'border-l-4 border-l-amber-500' : 'border-l-4 border-l-emerald-500'}>
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isDeposit ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                    {isDeposit ? '⬆ COD জমা' : '⬇ Income Withdraw'}
                  </span>
                  <span className="font-semibold text-sm">{r.riders?.name}</span>
                  <span className="text-xs text-muted-foreground">{r.riders?.phone}</span>
                </div>
                <div className="text-2xl font-black text-[#D6246E]">৳{Number(r.amount).toFixed(0)}</div>
                <div className="text-xs text-muted-foreground capitalize">{r.method}{r.account_info ? ` · ${r.account_info}` : ''}</div>
                {r.rider_note && <div className="text-xs italic mt-1">"{r.rider_note}"</div>}
                <div className="text-[11px] text-muted-foreground mt-1">{new Date(r.requested_at).toLocaleString('bn-BD')}</div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <Badge variant={r.status === 'completed' ? 'default' : r.status === 'rejected' ? 'destructive' : 'secondary'}>{r.status}</Badge>
                {r.status === 'pending' && (
                  <Button size="sm" onClick={() => { setEditing(r); setAdminNote(''); }} className="bg-[#D6246E] hover:bg-[#a01854]">Process</Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Settlement Process</DialogTitle></DialogHeader>
          {editing && (() => {
            const isDeposit = editing.request_type === 'cod_deposit' || (editing.request_type == null && editing.method === 'cash');
            return (
              <div className="space-y-3">
                <div className={`rounded-lg p-2.5 text-xs font-semibold ${isDeposit ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                  {isDeposit ? '⬆ COD জমা (Rider কোম্পানিকে cash দিচ্ছে)' : '⬇ Income Withdraw (Rider নিজের আয় তুলছেন)'}
                </div>
                <div className="text-sm">
                  <strong>{editing.riders?.name}</strong> · ৳{Number(editing.amount).toFixed(0)} · {editing.method}
                </div>
                {editing.account_info && (
                  <div className="text-xs bg-zinc-50 rounded-lg p-2">
                    <span className="text-zinc-500">Account:</span> <span className="font-mono font-semibold">{editing.account_info}</span>
                  </div>
                )}
                {editing.proof_image_url && <ProofImage path={editing.proof_image_url} />}
                <div>
                  <Label className="text-xs">Admin Note</Label>
                  <Textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} rows={2} maxLength={300} />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {isDeposit
                    ? '"Completed" দিলে rider এর সব pending COD জমা settled হিসেবে mark হবে।'
                    : '"Completed" দিলে rider এর withdraw পরিশোধ মার্ক হবে (ledger অপরিবর্তিত)।'}
                </p>
              </div>
            );
          })()}
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={() => setStatus('rejected')}>Reject</Button>
            <Button variant="outline" onClick={() => setStatus('approved')}>Approve</Button>
            <Button onClick={() => setStatus('completed')} className="bg-green-600 hover:bg-green-700">Completed</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProofImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { signProofUrl(path).then(setUrl); }, [path]);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <div className="text-[11px] text-muted-foreground mb-1">📷 Payment proof</div>
      <img src={url} alt="proof" className="max-h-48 rounded-lg border" />
    </a>
  );
}



/* ───────── Issues ───────── */
function IssuesTab() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [editing, setEditing] = useState<any>(null);
  const [adminNote, setAdminNote] = useState('');

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-issues', filter],
    queryFn: async () => {
      let q = supabase
        .from('rider_issue_reports')
        .select('*, riders(name, phone), online_orders(order_code, customer_name, customer_phone)')
        .order('created_at', { ascending: false });
      if (filter === 'open') q = q.in('status', ['open', 'in_review']);
      const { data } = await q.limit(100);
      return data || [];
    },
  });

  const setStatus = async (status: 'in_review' | 'resolved' | 'dismissed') => {
    if (!editing) return;
    const { error } = await supabase.from('rider_issue_reports').update({
      status,
      admin_note: adminNote.trim() || null,
      resolved_at: status === 'resolved' || status === 'dismissed' ? new Date().toISOString() : null,
    }).eq('id', editing.id);
    if (error) return toast.error(error.message);
    toast.success('✅ Updated');
    setEditing(null); setAdminNote('');
    qc.invalidateQueries({ queryKey: ['admin-issues'] });
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button size="sm" variant={filter === 'open' ? 'default' : 'outline'} onClick={() => setFilter('open')}>Open</Button>
        <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All</Button>
      </div>
      {rows.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">কোনো issue নেই</CardContent></Card>}
      {rows.map((r: any) => (
        <Card key={r.id} className={r.status === 'open' ? 'border-amber-300' : ''}>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm">{r.riders?.name} · <span className="text-xs text-muted-foreground">{r.riders?.phone}</span></div>
                <div className="text-sm font-semibold text-amber-700 mt-0.5">{ISSUE_LABEL[r.category] || r.category}</div>
                {r.online_orders && (
                  <div className="text-xs text-muted-foreground">Order #{r.online_orders.order_code} · {r.online_orders.customer_name} · {r.online_orders.customer_phone}</div>
                )}
              </div>
              <Badge variant={r.status === 'resolved' ? 'default' : r.status === 'dismissed' ? 'secondary' : 'destructive'}>{r.status}</Badge>
            </div>
            <p className="text-sm bg-zinc-50 p-2 rounded">{r.description}</p>
            <div className="flex items-center justify-between">
              <div className="text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString('bn-BD')}</div>
              {(r.status === 'open' || r.status === 'in_review') && (
                <Button size="sm" onClick={() => { setEditing(r); setAdminNote(r.admin_note || ''); }} className="bg-[#D6246E] hover:bg-[#a01854]">Process</Button>
              )}
            </div>
            {r.admin_note && <p className="text-xs text-blue-700 italic">Admin: {r.admin_note}</p>}
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Issue Process</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="text-sm font-semibold">{ISSUE_LABEL[editing.category]}</div>
              <p className="text-sm bg-zinc-50 p-2 rounded">{editing.description}</p>
              <div>
                <Label className="text-xs">Admin Note (rider দেখবে)</Label>
                <Textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} rows={3} maxLength={500} />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setStatus('in_review')}>In Review</Button>
            <Button variant="secondary" onClick={() => setStatus('dismissed')}>Dismiss</Button>
            <Button onClick={() => setStatus('resolved')} className="bg-green-600 hover:bg-green-700">Resolved</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ───────── Riders (expiry edit) ───────── */
function RidersTab() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<any>(null);
  const [adjust, setAdjust] = useState<any>(null);
  const [nidExp, setNidExp] = useState('');
  const [licExp, setLicExp] = useState('');

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-riders'],
    queryFn: async () => {
      const { data } = await supabase
        .from('riders')
        .select('id, name, phone, is_active, is_online, nid_expiry, license_expiry, total_deliveries, total_cod_collected, vehicle_no')
        .order('name');
      return data || [];
    },
  });

  const open = (r: any) => {
    setEditing(r);
    setNidExp(r.nid_expiry || '');
    setLicExp(r.license_expiry || '');
  };

  const save = async () => {
    if (!editing) return;
    const { error } = await supabase.from('riders').update({
      nid_expiry: nidExp || null,
      license_expiry: licExp || null,
    }).eq('id', editing.id);
    if (error) return toast.error(error.message);
    toast.success('✅ Saved');
    setEditing(null);
    qc.invalidateQueries({ queryKey: ['admin-riders'] });
  };

  const daysUntil = (d?: string | null) => {
    if (!d) return null;
    return Math.floor((new Date(d).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="space-y-2">
      {rows.map((r: any) => {
        const nidDays = daysUntil(r.nid_expiry);
        const licDays = daysUntil(r.license_expiry);
        const warn = (nidDays != null && nidDays < 30) || (licDays != null && licDays < 30);
        return (
          <Card key={r.id} className={warn ? 'border-amber-300' : ''}>
            <CardContent className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-sm flex items-center gap-2">
                  {r.name}
                  {r.is_online && <span className="w-2 h-2 rounded-full bg-green-500" />}
                  {warn && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                </div>
                <div className="text-xs text-muted-foreground">{r.phone} {r.vehicle_no && `· ${r.vehicle_no}`}</div>
                <div className="text-[11px] text-muted-foreground mt-1 flex gap-3">
                  <span className={nidDays != null && nidDays < 30 ? 'text-amber-700 font-semibold' : ''}>
                    NID: {r.nid_expiry ? `${r.nid_expiry}${nidDays! < 0 ? ' (Expired)' : ` (${nidDays}d)`}` : '—'}
                  </span>
                  <span className={licDays != null && licDays < 30 ? 'text-amber-700 font-semibold' : ''}>
                    License: {r.license_expiry ? `${r.license_expiry}${licDays! < 0 ? ' (Expired)' : ` (${licDays}d)`}` : '—'}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Button size="sm" variant="outline" onClick={() => open(r)}>Edit Expiry</Button>
                <Button size="sm" variant="outline" onClick={() => setAdjust(r)} className="border-[#D6246E]/30 text-[#D6246E] hover:bg-[#D6246E]/5">
                  <Coins className="w-3 h-3 mr-1" /> Bonus/Penalty
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Document Expiry — {editing?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">NID Expiry</Label>
              <Input type="date" value={nidExp} onChange={(e) => setNidExp(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">License Expiry</Label>
              <Input type="date" value={licExp} onChange={(e) => setLicExp(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={save} className="bg-[#D6246E] hover:bg-[#a01854]">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdjustEarningsDialog rider={adjust} open={!!adjust} onOpenChange={(o) => !o && setAdjust(null)} />
    </div>
  );
}
