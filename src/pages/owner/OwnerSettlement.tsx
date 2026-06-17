import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { Wallet, Plus, Trash2, Star, Banknote, Upload } from 'lucide-react';
import {
  useOwnerPayoutAccounts, useUpsertOwnerPayoutAccount, useDeleteOwnerPayoutAccount,
  useOwnerCodBalance, useOwnerSettlementRequests, useCreateOwnerSettlement,
} from '@/hooks/useOwnerSettlement';
import { methodLabel, uploadPaymentProof, type PayoutMethod } from '@/hooks/usePayoutAccounts';

export default function OwnerSettlement() {
  const { data: accs = [] } = useOwnerPayoutAccounts();
  const { data: balance } = useOwnerCodBalance();
  const { data: history = [] } = useOwnerSettlementRequests();
  const [openAdd, setOpenAdd] = useState(false);
  const [openRequest, setOpenRequest] = useState(false);

  const available = balance?.available ?? 0;
  const total = balance?.total_cod_collected ?? 0;
  const pending = balance?.pending_settlement ?? 0;
  const paid = balance?.paid_settlement ?? 0;

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Wallet className="w-6 h-6 text-primary" /> COD Settlement
        </h1>
        <p className="text-sm text-muted-foreground">আপনার রেস্তোরাঁর COD থেকে কোম্পানি থেকে যত টাকা পাবেন</p>
      </div>

      {/* Balance cards */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="border-2 border-emerald-200 bg-emerald-50">
          <CardContent className="p-4">
            <div className="text-[11px] text-emerald-700 font-semibold uppercase">পাওনা (Available)</div>
            <div className="text-3xl font-black text-emerald-700">৳{available.toFixed(0)}</div>
          </CardContent>
        </Card>
        <Card className="border-2 border-amber-200 bg-amber-50">
          <CardContent className="p-4">
            <div className="text-[11px] text-amber-700 font-semibold uppercase">Pending Request</div>
            <div className="text-3xl font-black text-amber-700">৳{pending.toFixed(0)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase">মোট সংগ্রহ</div>
            <div className="text-lg font-bold">৳{total.toFixed(0)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11px] text-muted-foreground uppercase">পরিশোধিত</div>
            <div className="text-lg font-bold">৳{paid.toFixed(0)}</div>
          </CardContent>
        </Card>
      </div>

      <Button
        size="lg"
        disabled={available <= 0 || accs.length === 0}
        onClick={() => setOpenRequest(true)}
        className="w-full bg-primary hover:bg-primary/90 text-base font-bold h-12"
      >
        💸 Settlement Request পাঠান
      </Button>
      {accs.length === 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 text-center">
          নিচে আপনার bKash/Nagad/Bank নম্বর যোগ করুন
        </p>
      )}

      {/* Payout accounts */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-sm">আমার Payout Accounts</div>
            <div className="text-[11px] text-muted-foreground">টাকা এই নম্বরে আসবে</div>
          </div>
          <Button size="sm" onClick={() => setOpenAdd(true)}>
            <Plus className="w-4 h-4 mr-1" /> Add
          </Button>
        </div>
        {accs.length === 0 && <div className="text-xs text-center py-3 text-muted-foreground">কোনো account নেই</div>}
        <div className="space-y-2">
          {accs.map((a) => (
            <PayoutRow key={a.id} a={a} />
          ))}
        </div>
      </Card>

      {/* History */}
      <Card className="p-4 space-y-2">
        <div className="font-bold text-sm">Request History</div>
        {history.length === 0 && <div className="text-xs text-muted-foreground text-center py-3">কোনো request নেই</div>}
        {history.map((r: any) => (
          <div key={r.id} className="border rounded-lg p-3 flex items-center justify-between">
            <div>
              <div className="font-bold">৳{Number(r.amount).toFixed(0)} <span className="text-xs font-normal text-muted-foreground">· {r.method}</span></div>
              <div className="text-[11px] text-muted-foreground">{new Date(r.requested_at).toLocaleString('bn-BD')}</div>
              {r.admin_note && <div className="text-[11px] text-blue-700 italic">Admin: {r.admin_note}</div>}
            </div>
            <Badge variant={r.status === 'completed' ? 'default' : r.status === 'rejected' ? 'destructive' : 'secondary'}>
              {r.status}
            </Badge>
          </div>
        ))}
      </Card>

      <AddPayoutDialog open={openAdd} onOpenChange={setOpenAdd} />
      <RequestDialog
        open={openRequest}
        onOpenChange={setOpenRequest}
        available={available}
        accounts={accs}
      />
    </div>
  );
}

function PayoutRow({ a }: { a: any }) {
  const upsert = useUpsertOwnerPayoutAccount();
  const del = useDeleteOwnerPayoutAccount();
  const setDefault = async () => {
    try { await upsert.mutateAsync({ ...a, is_default: true }); toast.success('Default সেট হয়েছে'); }
    catch (e: any) { toast.error(e.message); }
  };
  return (
    <div className={`rounded-xl border p-3 flex items-center gap-3 ${a.is_default ? 'border-primary bg-primary/5' : 'border-zinc-200'}`}>
      <Badge variant="outline" className="capitalize">{methodLabel(a.method)}</Badge>
      <div className="flex-1 min-w-0">
        <div className="font-mono font-bold text-sm">{a.account_number}</div>
        <div className="text-[11px] text-muted-foreground truncate">{a.account_name}{a.branch ? ` · ${a.branch}` : ''}</div>
      </div>
      {a.is_default
        ? <Badge className="bg-primary"><Star className="w-3 h-3 mr-1" />Default</Badge>
        : <Button size="sm" variant="outline" onClick={setDefault}>Default</Button>}
      <button onClick={() => { if (confirm('Delete?')) del.mutate(a.id); }} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg">
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}

function AddPayoutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const upsert = useUpsertOwnerPayoutAccount();
  const [method, setMethod] = useState<PayoutMethod>('bkash');
  const [name, setName] = useState('');
  const [num, setNum] = useState('');
  const [branch, setBranch] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const save = async () => {
    if (!name.trim() || !num.trim()) return toast.error('সব ঘর পূরণ করুন');
    try {
      await upsert.mutateAsync({
        method, account_name: name.trim(), account_number: num.trim(),
        branch: method === 'bank' ? (branch.trim() || null) : null,
        is_default: isDefault,
      });
      toast.success('Account সেভ হয়েছে');
      setName(''); setNum(''); setBranch(''); setIsDefault(false); setMethod('bkash');
      onOpenChange(false);
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Payout Account যোগ করুন</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">পদ্ধতি</Label>
            <RadioGroup value={method} onValueChange={(v: any) => setMethod(v)} className="grid grid-cols-4 gap-2 mt-1">
              {(['bkash','nagad','upay','bank'] as PayoutMethod[]).map((m) => (
                <label key={m} className="flex items-center gap-1 border rounded-lg px-2 py-1.5 cursor-pointer text-xs">
                  <RadioGroupItem value={m} /> {methodLabel(m)}
                </label>
              ))}
            </RadioGroup>
          </div>
          <div><Label className="text-xs">নাম</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label className="text-xs">{method === 'bank' ? 'Account নম্বর' : 'মোবাইল নম্বর'}</Label><Input value={num} onChange={(e) => setNum(e.target.value)} /></div>
          {method === 'bank' && <div><Label className="text-xs">Branch</Label><Input value={branch} onChange={(e) => setBranch(e.target.value)} /></div>}
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Default account
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={upsert.isPending}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestDialog({
  open, onOpenChange, available, accounts,
}: { open: boolean; onOpenChange: (v: boolean) => void; available: number; accounts: any[] }) {
  const create = useCreateOwnerSettlement();
  const def = accounts.find((a) => a.is_default) ?? accounts[0];
  const [accountId, setAccountId] = useState(def?.id ?? '');
  const [amount, setAmount] = useState(String(Math.floor(available)));
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);

  const submit = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return toast.error('সঠিক পরিমাণ দিন');
    if (amt > available + 0.01) return toast.error(`সর্বোচ্চ ৳${available.toFixed(0)} request করা যাবে`);
    if (!accountId) return toast.error('Account সিলেক্ট করুন');
    if (!agree) return toast.error('Terms মেনে নিতে হবে');
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return toast.error('Account পাওয়া যায়নি');
    try {
      await create.mutateAsync({
        amount: amt,
        payout_account_id: acc.id,
        method: acc.method,
        account_info: `${acc.account_name} · ${acc.account_number}${acc.branch ? ' · ' + acc.branch : ''}`,
        owner_note: note.trim() || null,
      });
      toast.success('✅ Request পাঠানো হয়েছে');
      onOpenChange(false); setNote(''); setAgree(false);
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>💸 Settlement Request</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-sm">
            পাওনা: <strong className="text-emerald-700">৳{available.toFixed(0)}</strong>
          </div>
          <div>
            <Label className="text-xs">পরিমাণ (৳)</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} max={available} />
          </div>
          <div>
            <Label className="text-xs">কোন নম্বরে পাবেন?</Label>
            <div className="space-y-1.5 mt-1">
              {accounts.map((a) => {
                const sel = accountId === a.id;
                return (
                  <button
                    key={a.id} type="button" onClick={() => setAccountId(a.id)}
                    className={`w-full text-left rounded-xl border-2 p-2.5 flex items-center gap-2 ${sel ? 'border-primary bg-primary/5' : 'border-zinc-200'}`}
                  >
                    <Badge variant="outline">{methodLabel(a.method)}</Badge>
                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-sm font-bold">{a.account_number}</div>
                      <div className="text-[10px] text-muted-foreground truncate">{a.account_name}{a.branch ? ` · ${a.branch}` : ''}</div>
                    </div>
                    {a.is_default && <Badge className="bg-primary text-[10px]">Default</Badge>}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label className="text-xs">নোট (ঐচ্ছিক)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </div>
          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} className="mt-0.5" />
            <span>
              আমি <Link to="/terms" target="_blank" className="text-primary underline">Terms</Link> ও
              {' '}<Link to="/privacy" target="_blank" className="text-primary underline">Privacy</Link> মেনে নিচ্ছি।
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending ? 'পাঠাচ্ছি...' : 'Request পাঠান'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
