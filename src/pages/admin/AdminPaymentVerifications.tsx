import { useEffect, useState } from 'react';
import { usePaymentVerifications, useResolvePaymentVerification } from '@/hooks/usePhase4Admin';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Check, X, AlertTriangle, ShieldCheck, Image as ImageIcon, CreditCard } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonList } from '@/components/admin/AdminSkeleton';
import { formatDistanceToNow } from 'date-fns';
import { signProofUrl } from '@/hooks/usePayoutAccounts';

type Src = 'all' | 'entry_order' | 'rider_cod_settlement' | 'owner_credit_topup' | 'other';

const sourceMeta: Record<Exclude<Src, 'all'>, { label: string; cls: string }> = {
  entry_order:           { label: 'Entry Order',     cls: 'bg-blue-600' },
  rider_cod_settlement:  { label: 'Rider COD',       cls: 'bg-emerald-600' },
  owner_credit_topup:    { label: 'Owner Credit',    cls: 'bg-purple-600' },
  other:                 { label: 'Other',           cls: 'bg-zinc-600' },
};
const methodCls: Record<string, string> = {
  bkash: 'bg-pink-100 text-pink-800',
  nagad: 'bg-orange-100 text-orange-800',
  upay: 'bg-emerald-100 text-emerald-800',
  bank: 'bg-blue-100 text-blue-800',
};

function ProofThumb({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { signProofUrl(path).then(setUrl); }, [path]);
  if (!url) return <div className="w-16 h-16 bg-zinc-100 rounded flex items-center justify-center"><ImageIcon className="w-5 h-5 text-zinc-400" /></div>;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="proof" className="w-16 h-16 object-cover rounded border" />
    </a>
  );
}

export default function AdminPaymentVerifications() {
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [src, setSrc] = useState<Src>('all');
  const { data = [], isLoading } = usePaymentVerifications(tab);
  const resolve = useResolvePaymentVerification();
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [markPaid, setMarkPaid] = useState(true);

  const rows = (data as any[]).filter((v) => src === 'all' || v.source === src);

  const approve = async (v: any) => {
    try {
      await resolve.mutateAsync({ id: v.id, status: 'approved', mark_order_paid: markPaid && v.source === 'entry_order', order_id: v.order_id });
      toast.success('Approved');
    } catch (e: any) { toast.error(e.message); }
  };
  const reject = async () => {
    if (!rejectId) return;
    try {
      await resolve.mutateAsync({ id: rejectId, status: 'rejected', reject_reason: reason });
      setRejectId(null); setReason('');
      toast.success('Rejected');
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2"><ShieldCheck className="h-6 w-6" /> Payment Verification Queue</h1>
        <p className="text-sm text-muted-foreground mt-1">Entry / Rider COD / Owner credit top-up — সব proof একসাথে। Duplicate TrxID auto-flag।</p>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList>
            <TabsTrigger value="pending">Pending</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
          </TabsList>
        </Tabs>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Checkbox checked={markPaid} onCheckedChange={(v) => setMarkPaid(!!v)} />
          Entry order approve হলে paid mark
        </label>
      </div>

      <div className="flex gap-1 flex-wrap">
        {(['all','entry_order','rider_cod_settlement','owner_credit_topup','other'] as Src[]).map((s) => (
          <button key={s} onClick={() => setSrc(s)}
            className={`text-xs px-3 py-1 rounded-full border ${src === s ? 'bg-zinc-900 text-white border-zinc-900' : 'bg-white text-zinc-700 border-zinc-200'}`}>
            {s === 'all' ? 'All' : sourceMeta[s].label}
          </button>
        ))}
      </div>

      {isLoading && <SkeletonList rows={4} />}
      {!isLoading && rows.length === 0 && (
        <AdminEmptyState
          icon={CreditCard}
          title={`কোনো ${tab} Verification নেই`}
          description="Payment verification request আসলে এখানে দেখা যাবে। Approve বা Reject করতে পারবেন।"
          colorClass="text-blue-600"
          bgClass="bg-blue-500/10"
        />
      )}

      <div className="space-y-2">
        {rows.map((v: any) => {
          const sm = sourceMeta[(v.source as keyof typeof sourceMeta) || 'entry_order'];
          return (
          <Card key={v.id} className={v.is_duplicate ? 'border-orange-500/50 bg-orange-500/5' : ''}>
            <CardContent className="p-3 flex flex-col md:flex-row md:items-start gap-3">
              {v.proof_image_url ? <ProofThumb path={v.proof_image_url} /> : null}
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={sm.cls}>{sm.label}</Badge>
                  <Badge className={methodCls[v.payment_method] || ''} variant="outline">{v.payment_method.toUpperCase()}</Badge>
                  <span className="font-mono text-sm font-bold">{v.trx_id}</span>
                  <Badge>৳{Number(v.amount).toFixed(0)}</Badge>
                  {v.is_duplicate && (
                    <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" /> Duplicate</Badge>
                  )}
                  {v.status === 'approved' && <Badge className="bg-green-600">Approved</Badge>}
                  {v.status === 'rejected' && <Badge variant="destructive">Rejected</Badge>}
                </div>
                {v.source === 'entry_order' && (
                  <div className="text-xs text-muted-foreground">
                    Order: <span className="font-mono">{v.online_orders?.order_code || '—'}</span> • {v.online_orders?.customer_name} • {v.online_orders?.customer_phone}
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  {v.entry_users?.name && <>Entry: {v.entry_users.name} ({v.entry_users.phone}) • Trust: {Number(v.entry_users?.trust_score ?? 0).toFixed(0)} • </>}
                  {v.payer_name && <>Payer: {v.payer_name} {v.payer_phone ? `(${v.payer_phone})` : ''} • </>}
                  {formatDistanceToNow(new Date(v.created_at), { addSuffix: true })}
                </div>
                {v.reject_reason && v.status === 'pending' && <div className="text-[11px] text-zinc-500">Note: {v.reject_reason}</div>}
                {v.status === 'rejected' && v.reject_reason && (
                  <div className="text-xs text-destructive">Reason: {v.reject_reason}</div>
                )}
              </div>
              {v.status === 'pending' && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => approve(v)} disabled={resolve.isPending}>
                    <Check className="h-4 w-4 mr-1" /> Approve
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setRejectId(v.id)} disabled={resolve.isPending}>
                    <X className="h-4 w-4 mr-1" /> Reject
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );})}
      </div>

      <Dialog open={!!rejectId} onOpenChange={(o) => { if (!o) { setRejectId(null); setReason(''); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Reject reason</DialogTitle></DialogHeader>
          <div>
            <Label>কারণ</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="যেমন: TrxID যাচাই করে পাওয়া যায়নি" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectId(null)}>বাতিল</Button>
            <Button variant="destructive" onClick={reject} disabled={!reason || resolve.isPending}>Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
