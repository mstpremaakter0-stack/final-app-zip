import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useRiderPayoutAccounts, usePlatformPayoutAccounts, methodLabel, uploadPaymentProof } from '@/hooks/usePayoutAccounts';
import { Link } from 'react-router-dom';
import { Wallet, Banknote, ArrowDownToLine, ArrowUpFromLine, Upload, Copy, Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  riderId: string;
  pendingAmount: number;
  earnedAvailable: number;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSubmitted: () => void;
}

type Mode = 'cod_deposit' | 'income_withdraw';
type DepositChannel = 'digital' | 'cash';

export default function WithdrawRequestDialog({
  riderId, pendingAmount, earnedAvailable, open, onOpenChange, onSubmitted,
}: Props) {
  const { data: accounts = [] } = useRiderPayoutAccounts(riderId);
  const { data: platformAccs = [] } = usePlatformPayoutAccounts({ activeOnly: true });
  const [mode, setMode] = useState<Mode>('cod_deposit');
  const [channel, setChannel] = useState<DepositChannel>('digital');
  const [platformAccountId, setPlatformAccountId] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(pendingAmount > 0 ? 'cod_deposit' : 'income_withdraw');
    const def = accounts.find((a) => a.is_default) ?? accounts[0];
    if (def) setAccountId(def.id);
    if (platformAccs.length && !platformAccountId) setPlatformAccountId(platformAccs[0].id);
    setProofFile(null); setProofPreview(null);
  }, [open]);

  useEffect(() => {
    if (mode === 'cod_deposit') {
      setAmount(pendingAmount > 0 ? String(Math.floor(pendingAmount)) : '');
    } else {
      setAmount(earnedAvailable > 0 ? String(Math.floor(earnedAvailable)) : '');
    }
  }, [mode, pendingAmount, earnedAvailable]);

  const pickProof = (f: File | null) => {
    setProofFile(f);
    setProofPreview(f ? URL.createObjectURL(f) : null);
  };

  const copyText = async (t: string) => {
    try { await navigator.clipboard.writeText(t); toast.success('Copied'); } catch { /* ignore */ }
  };

  const submit = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return toast.error('সঠিক পরিমাণ দিন');
    if (!agree) return toast.error('Terms & Privacy মেনে নিতে হবে');

    let method = 'cash';
    let account_info: string | null = null;
    let payout_account_id: string | null = null;
    let proof_url: string | null = null;

    if (mode === 'income_withdraw') {
      if (amt > earnedAvailable + 0.01) return toast.error(`Available ৳${earnedAvailable.toFixed(0)} এর বেশি দেওয়া যাবে না`);
      if (!accountId) return toast.error('একটি payout account সিলেক্ট করুন');
      const acc = accounts.find((a) => a.id === accountId);
      if (!acc) return toast.error('Account পাওয়া যায়নি');
      method = acc.method;
      account_info = `${acc.account_name} · ${acc.account_number}${acc.branch ? ' · ' + acc.branch : ''}`;
      payout_account_id = acc.id;
    } else {
      if (amt > pendingAmount + 0.01) return toast.error(`বকেয়া ৳${pendingAmount.toFixed(0)} এর বেশি জমা দেওয়া যাবে না`);
      if (channel === 'digital') {
        const pa = platformAccs.find((p) => p.id === platformAccountId);
        if (!pa) return toast.error('Super-admin payout account সিলেক্ট করুন');
        if (!proofFile) return toast.error('Send Money proof image upload করুন');
        method = pa.method;
        account_info = `Sent to: ${pa.account_name} · ${pa.account_number}${pa.branch ? ' · ' + pa.branch : ''}`;
        try {
          proof_url = await uploadPaymentProof(proofFile);
        } catch (e: any) { return toast.error('Proof upload ব্যর্থ: ' + e.message); }
      } else {
        method = 'cash';
        account_info = 'Cash hand-over to admin/office';
      }
    }

    setBusy(true);
    const { error } = await supabase.from('rider_settlement_requests').insert({
      rider_id: riderId,
      amount: amt,
      method,
      account_info,
      payout_account_id,
      accepted_terms: true,
      rider_note: note.trim() || null,
      request_type: mode,
      proof_image_url: proof_url,
    } as any);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(mode === 'cod_deposit' ? '✅ COD জমা request পাঠানো হয়েছে' : '✅ Withdraw request পাঠানো হয়েছে');
    onOpenChange(false);
    setAmount(''); setNote(''); setAgree(false); pickProof(null);
    onSubmitted();
  };

  const selectedPlatform = platformAccs.find((p) => p.id === platformAccountId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#D6246E]" /> Settlement Request
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <ModeCard active={mode === 'cod_deposit'} onClick={() => setMode('cod_deposit')}
              icon={ArrowUpFromLine} title="COD জমা দিন" subtitle="কোম্পানিকে"
              amount={pendingAmount} tone="amber" />
            <ModeCard active={mode === 'income_withdraw'} onClick={() => setMode('income_withdraw')}
              icon={ArrowDownToLine} title="Income Withdraw" subtitle="নিজের আয়"
              amount={earnedAvailable} tone="emerald" />
          </div>

          <div className={cn('text-[11px] rounded-lg p-2.5 leading-snug',
            mode === 'cod_deposit' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>
            {mode === 'cod_deposit'
              ? '💵 আপনি কোম্পানিকে COD টাকা ফেরত দিচ্ছেন। bKash/Nagad/Bank দিয়ে পাঠান অথবা office এ cash দিন।'
              : '💰 আপনার অর্জিত কমিশন bKash/Nagad/Bank এ পাঠাতে চাইছেন।'}
          </div>

          <div>
            <Label className="text-xs">পরিমাণ (৳)</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)}
              max={mode === 'cod_deposit' ? pendingAmount : earnedAvailable} />
            <p className="text-[10px] text-muted-foreground mt-1">
              {mode === 'cod_deposit'
                ? `সর্বোচ্চ ৳${pendingAmount.toFixed(0)} জমা দেওয়া যাবে`
                : `সর্বোচ্চ ৳${earnedAvailable.toFixed(0)} তোলা যাবে`}
            </p>
          </div>

          {mode === 'cod_deposit' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setChannel('digital')}
                  className={cn('rounded-xl border-2 p-2.5 text-xs font-bold',
                    channel === 'digital' ? 'border-[#D6246E] bg-rose-50 text-[#D6246E]' : 'border-zinc-200')}>
                  📱 Mobile/Bank পাঠাব
                </button>
                <button type="button" onClick={() => setChannel('cash')}
                  className={cn('rounded-xl border-2 p-2.5 text-xs font-bold',
                    channel === 'cash' ? 'border-[#D6246E] bg-rose-50 text-[#D6246E]' : 'border-zinc-200')}>
                  💵 Office এ cash দেব
                </button>
              </div>

              {channel === 'digital' && (
                <>
                  <div>
                    <Label className="text-xs">Super-admin এর কোন নম্বরে পাঠাবেন?</Label>
                    {platformAccs.length === 0 ? (
                      <div className="text-xs text-rose-700 bg-rose-50 rounded-lg p-2 mt-1">
                        Admin এখনও কোনো payout account সেট করেনি। Cash option ব্যবহার করুন।
                      </div>
                    ) : (
                      <div className="space-y-1.5 mt-1">
                        {platformAccs.map((p) => {
                          const sel = platformAccountId === p.id;
                          return (
                            <button key={p.id} type="button" onClick={() => setPlatformAccountId(p.id)}
                              className={`w-full text-left rounded-xl border-2 p-2.5 ${sel ? 'border-[#D6246E] bg-rose-50' : 'border-zinc-200'}`}>
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">{methodLabel(p.method)}</Badge>
                                <div className="flex-1 min-w-0">
                                  <div className="font-mono text-sm font-bold flex items-center gap-1">
                                    {p.account_number}
                                    <span onClick={(e) => { e.stopPropagation(); copyText(p.account_number); }}
                                      className="cursor-pointer p-0.5 hover:bg-zinc-200 rounded">
                                      <Copy className="w-3 h-3" />
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-muted-foreground truncate">{p.account_name}{p.branch ? ` · ${p.branch}` : ''}</div>
                                </div>
                              </div>
                              {sel && p.instructions && (
                                <div className="text-[10px] text-amber-800 bg-amber-50 rounded p-1.5 mt-1.5">{p.instructions}</div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label className="text-xs flex items-center gap-1"><ImageIcon className="w-3 h-3" /> Payment Proof Screenshot</Label>
                    <div className="mt-1">
                      <label className="flex items-center justify-center gap-2 border-2 border-dashed border-zinc-300 rounded-xl p-3 cursor-pointer hover:border-[#D6246E] hover:bg-rose-50">
                        <Upload className="w-4 h-4" />
                        <span className="text-xs font-semibold">{proofFile ? 'Change file' : 'Send Money screenshot upload করুন'}</span>
                        <input type="file" accept="image/*" className="hidden"
                          onChange={(e) => pickProof(e.target.files?.[0] ?? null)} />
                      </label>
                      {proofPreview && (
                        <img src={proofPreview} alt="proof" className="mt-2 max-h-40 rounded-lg border" />
                      )}
                    </div>
                  </div>
                </>
              )}

              {channel === 'cash' && (
                <div className="rounded-xl border-2 border-amber-200 bg-amber-50/60 p-3 flex items-center gap-3">
                  <Banknote className="w-6 h-6 text-amber-700" />
                  <div className="text-xs text-amber-900">
                    <div className="font-bold">Office cash hand-over</div>
                    <div className="text-[10px]">Admin/Office এ গিয়ে এই amount cash দিন।</div>
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'income_withdraw' && (
            <div>
              <Label className="text-xs">কোন নম্বরে টাকা পাবেন?</Label>
              {accounts.length === 0 ? (
                <div className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mt-1">
                  আগে Profile-এ গিয়ে আপনার bKash/Nagad/Upay/Bank নম্বর যোগ করুন।
                </div>
              ) : (
                <div className="space-y-1.5 mt-1">
                  {accounts.map((a) => {
                    const sel = accountId === a.id;
                    return (
                      <button key={a.id} type="button" onClick={() => setAccountId(a.id)}
                        className={`w-full text-left rounded-xl border-2 p-2.5 flex items-center gap-2 ${sel ? 'border-[#D6246E] bg-rose-50' : 'border-zinc-200'}`}>
                        <Badge variant="outline">{methodLabel(a.method)}</Badge>
                        <div className="flex-1 min-w-0">
                          <div className="font-mono text-sm font-bold">{a.account_number}</div>
                          <div className="text-[10px] text-muted-foreground truncate">{a.account_name}{a.branch ? ` · ${a.branch}` : ''}</div>
                        </div>
                        {a.is_default && <Badge className="bg-[#D6246E] text-[10px]">Default</Badge>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs">নোট (ঐচ্ছিক)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </div>

          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} className="mt-0.5" />
            <span>
              আমি <Link to="/terms" target="_blank" className="text-[#D6246E] underline">Terms & Conditions</Link> এবং
              {' '}<Link to="/privacy" target="_blank" className="text-[#D6246E] underline">Privacy Policy</Link> মেনে নিচ্ছি।
            </span>
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit}
            disabled={busy || (mode === 'income_withdraw' && accounts.length === 0)}
            className="bg-[#D6246E] hover:bg-[#a01854]">
            {busy ? 'পাঠাচ্ছি...' : 'Request পাঠান'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModeCard({
  active, onClick, icon: Icon, title, subtitle, amount, tone,
}: {
  active: boolean; onClick: () => void; icon: any; title: string; subtitle: string;
  amount: number; tone: 'amber' | 'emerald';
}) {
  const toneCls = tone === 'amber'
    ? (active ? 'border-amber-500 bg-amber-50' : 'border-zinc-200 bg-white hover:border-amber-300')
    : (active ? 'border-emerald-500 bg-emerald-50' : 'border-zinc-200 bg-white hover:border-emerald-300');
  const iconCls = tone === 'amber' ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-white';
  const amtCls = tone === 'amber' ? 'text-amber-700' : 'text-emerald-700';
  return (
    <button type="button" onClick={onClick}
      className={cn('rounded-2xl border-2 p-3 text-left transition-all', toneCls)}>
      <div className="flex items-center gap-2 mb-1.5">
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center', iconCls)}>
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 leading-tight">{subtitle}</div>
          <div className="font-bold text-xs leading-tight">{title}</div>
        </div>
      </div>
      <div className={cn('text-lg font-black', amtCls)}>৳{amount.toFixed(0)}</div>
    </button>
  );
}
