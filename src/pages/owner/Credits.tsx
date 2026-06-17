import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Wallet, Plus, Copy, CheckCircle2, XCircle, Clock, Upload, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantCredits, useCreditTransactions, usePlatformSettings } from '@/hooks/useRestaurantCredits';
import { usePlatformPayoutAccounts, uploadPaymentProof, methodLabel, type PayoutMethod } from '@/hooks/usePayoutAccounts';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { PolicyAgreementNote } from '@/components/PolicyAgreementNote';
import { useTranslation } from 'react-i18next';

const methodBg: Record<PayoutMethod, string> = {
  bkash: 'bg-pink-100 text-pink-700',
  nagad: 'bg-orange-100 text-orange-700',
  upay: 'bg-emerald-100 text-emerald-700',
  bank: 'bg-blue-100 text-blue-700',
};

const OwnerCredits = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: credits } = useRestaurantCredits(restaurant?.id);
  const { data: txs } = useCreditTransactions(restaurant?.id);
  const { data: settings } = usePlatformSettings();
  const { data: payoutAccounts = [] } = usePlatformPayoutAccounts({ activeOnly: true });
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const billingMode = (restaurant as any)?.billing_mode ?? 'credit';
  const isSubscription = billingMode === 'subscription';

  useEffect(() => {
    if (!restaurant?.id) return;
    const ch = supabase
      .channel(`credits-live-${restaurant.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'restaurant_credits',
        filter: `restaurant_id=eq.${restaurant.id}`,
      }, () => {
        qc.invalidateQueries({ queryKey: ['restaurant-credits', restaurant.id] });
      })
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'credit_transactions',
        filter: `restaurant_id=eq.${restaurant.id}`,
      }, () => {
        qc.invalidateQueries({ queryKey: ['credit-transactions', restaurant.id] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurant?.id, qc]);

  const [amount, setAmount] = useState('');
  const [bkashFrom, setBkashFrom] = useState('');
  const [trxId, setTrxId] = useState('');
  const [accountId, setAccountId] = useState<string>('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [agree, setAgree] = useState(false);
  const [txVisible, setTxVisible] = useState(10);

  const submit = useMutation({
    mutationFn: async () => {
      if (!restaurant) throw new Error('No restaurant');
      const amt = Number(amount);
      if (!amt || amt <= 0) throw new Error(t('ownerCredits.errAmount'));
      if (!bkashFrom.trim() || !trxId.trim()) throw new Error(t('ownerCredits.errBkash'));
      if (!agree) throw new Error('Terms ও Refund Policy মেনে নিতে হবে');
      let proofUrl: string | null = null;
      if (proofFile) proofUrl = await uploadPaymentProof(proofFile);
      const { error } = await supabase.from('credit_transactions').insert({
        restaurant_id: restaurant.id,
        amount: amt,
        type: 'load',
        status: 'pending',
        bkash_number: bkashFrom.trim(),
        bkash_trx_id: trxId.trim(),
        proof_image_url: proofUrl,
        payout_account_id: accountId || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t('ownerCredits.successTitle'), description: t('ownerCredits.successDesc') });
      setOpen(false); setAmount(''); setBkashFrom(''); setTrxId('');
      setAccountId(''); setProofFile(null); setAgree(false);
      qc.invalidateQueries({ queryKey: ['credit-transactions', restaurant?.id] });
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });


  const balance = Number(credits?.balance ?? 0);
  const negLimit = Number(credits?.negative_limit ?? 0);
  const isLow = balance <= 0;
  const isExhausted = balance <= -negLimit;

  return (
    <div className="p-4 md:p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-2xl font-extrabold">{t('ownerCredits.title')}</h2>
        <div className="flex items-center gap-2">
          <Badge className={isSubscription ? 'bg-green-100 text-green-700 border-green-200' : 'bg-blue-100 text-blue-700 border-blue-200'}>
            {isSubscription ? '📦 Subscription Mode' : '💳 Credit Mode'}
          </Badge>
          <button
            onClick={() => {
              qc.invalidateQueries({ queryKey: ['restaurant-credits', restaurant?.id] });
              qc.invalidateQueries({ queryKey: ['credit-transactions', restaurant?.id] });
            }}
            className="p-1.5 rounded-lg hover:bg-muted transition"
            title="Refresh balance"
          >
            <RefreshCw className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      {isSubscription && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm">
          <p className="font-semibold text-green-800 mb-1">✅ Subscription Mode চালু আছে</p>
          <p className="text-green-700">আপনার restaurant subscription mode-এ আছে — প্রতি order-এ credit কাটা হবে না। Credit শুধু entry portal delivery charge-এর জন্য ব্যবহার হবে।</p>
        </div>
      )}

      {isExhausted && !isSubscription && (
        <div className="mb-4 rounded-xl border-2 border-destructive bg-destructive/10 p-4 text-sm">
          <p className="font-extrabold text-destructive mb-1">🚫 ক্রেডিট শেষ — order নেওয়া বন্ধ আছে</p>
          <p className="text-foreground/80">নিচে থেকে credit load request পাঠান। Admin approve করার পর সাথে সাথে order আবার চালু হবে।</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <Card className={`p-4 ${isLow && !isSubscription ? 'border-destructive' : ''}`}>
          <Wallet className={`w-5 h-5 mb-2 ${isLow && !isSubscription ? 'text-destructive' : 'text-primary'}`} />
          <p className="text-xs text-muted-foreground">{t('ownerCredits.currentBalance')}</p>
          <p className={`text-2xl font-bold ${isLow && !isSubscription ? 'text-destructive' : 'text-foreground'}`}>৳{balance.toFixed(2)}</p>
          {!isSubscription && settings?.fee_percent && (
            <p className="text-[11px] text-muted-foreground mt-1">Fee: {settings.fee_percent}% per order</p>
          )}
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground mb-2">{t('ownerCredits.negativeLimit')}</p>
          <p className="text-2xl font-bold">৳{negLimit.toFixed(2)}</p>
          <p className="text-[11px] text-muted-foreground mt-1">{t('ownerCredits.negativeLimitHint')}</p>
        </Card>
        <Card className="p-4 flex items-center justify-center">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="w-full"><Plus className="w-4 h-4 mr-1" /> {t('ownerCredits.loadBtn')}</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>{t('ownerCredits.loadTitle')}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                {payoutAccounts.length > 0 ? (
                  <div>
                    <Label className="text-xs">যে নাম্বারে Send Money করেছেন</Label>
                    <div className="space-y-2 mt-1">
                      {payoutAccounts.map((a) => {
                        const selected = accountId === a.id;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => setAccountId(a.id)}
                            className={`w-full text-left rounded-xl border-2 p-3 flex items-center gap-3 transition-colors ${selected ? 'border-[#D6246E] bg-rose-50' : 'border-zinc-200 bg-background hover:border-zinc-300'}`}
                          >
                            <Badge className={methodBg[a.method]}>{methodLabel(a.method)}</Badge>
                            <div className="flex-1 min-w-0">
                              <div className="font-mono font-bold text-sm">{a.account_number}</div>
                              <div className="text-[11px] text-muted-foreground truncate">
                                {a.account_name}{a.branch ? ` · ${a.branch}` : ''}
                              </div>
                            </div>
                            <span
                              onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(a.account_number); toast({ title: t('ownerCredits.copied') }); }}
                              className="p-1.5 rounded-lg hover:bg-zinc-100 cursor-pointer"
                            >
                              <Copy className="w-4 h-4 text-zinc-500" />
                            </span>
                            {selected && <CheckCircle2 className="w-5 h-5 text-[#D6246E]" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="bg-secondary p-3 rounded-lg">
                    <p className="text-xs text-muted-foreground mb-1">{t('ownerCredits.sendToHint')}</p>
                    <div className="flex items-center gap-2">
                      <p className="font-mono font-bold text-lg">{settings?.bkash_number || '—'}</p>
                      <button onClick={() => { navigator.clipboard.writeText(settings?.bkash_number || ''); toast({ title: t('ownerCredits.copied') }); }}>
                        <Copy className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <Label>{t('ownerCredits.amountLabel')}</Label>
                  <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" />
                </div>
                <div>
                  <Label>{t('ownerCredits.senderLabel')}</Label>
                  <Input value={bkashFrom} onChange={(e) => setBkashFrom(e.target.value)} placeholder="01XXXXXXXXX" />
                </div>
                <div>
                  <Label>{t('ownerCredits.trxLabel')}</Label>
                  <Input value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder="TRX1234ABCD" />
                </div>

                <div>
                  <Label className="text-xs">Proof screenshot (ঐচ্ছিক)</Label>
                  <label className="flex items-center gap-2 mt-1 border rounded-lg p-2 cursor-pointer hover:bg-muted">
                    <Upload className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs flex-1 truncate">{proofFile ? proofFile.name : 'ছবি আপলোড করুন'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} />
                  </label>
                </div>

                <label className="flex items-start gap-2 text-xs cursor-pointer">
                  <Checkbox checked={agree} onCheckedChange={(v) => setAgree(!!v)} className="mt-0.5" />
                  <span>
                    আমি <PolicyAgreementNote action="" className="inline !text-xs" />
                  </span>
                </label>

                <Button className="w-full" onClick={() => submit.mutate()} disabled={submit.isPending || !agree}>
                  {t('ownerCredits.submitRequest')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="font-bold mb-3">{t('ownerCredits.txHistory')}</h3>
        {!txs?.length ? (
          <p className="text-sm text-muted-foreground">{t('ownerCredits.txEmpty')}</p>
        ) : (
          <div className="space-y-2">
            {txs.slice(0, txVisible).map((tx) => {
              const amt = Number(tx.amount);
              const positive = amt >= 0;
              return (
                <div key={tx.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                  <div className="flex items-center gap-2">
                    {tx.status === 'pending' ? <Clock className="w-4 h-4 text-muted-foreground" /> :
                     tx.status === 'approved' ? <CheckCircle2 className="w-4 h-4 text-primary" /> :
                     <XCircle className="w-4 h-4 text-destructive" />}
                    <div>
                      <p className="text-sm font-medium capitalize">{tx.type} {tx.bkash_trx_id && <span className="text-xs text-muted-foreground">· {tx.bkash_trx_id}</span>}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(tx.created_at).toLocaleString()} · {tx.status}</p>
                    </div>
                  </div>
                  <p className={`font-bold ${positive ? 'text-primary' : 'text-destructive'}`}>
                    {positive ? '+' : ''}৳{amt.toFixed(2)}
                  </p>
                </div>
              );
            })}
            {txs.length > txVisible && (
              <div className="pt-2 flex justify-center">
                <Button variant="outline" size="sm" onClick={() => setTxVisible((v) => v + 10)}>
                  {t('common.seeMore')} ({txs.length - txVisible})
                </Button>
              </div>
            )}
            {txVisible > 10 && txs.length <= txVisible && (
              <div className="pt-2 flex justify-center">
                <Button variant="ghost" size="sm" onClick={() => setTxVisible(10)}>
                  {t('common.seeLess')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
};

export default OwnerCredits;
