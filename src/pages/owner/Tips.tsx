import { useState } from 'react';
import { Heart, Wallet, Send, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useStaffTipWallets, useTipTransactions, usePayoutTip, StaffTipWallet } from '@/hooks/useStaffTips';
import { cn } from '@/lib/utils';

const Tips = () => {
  const { t, i18n } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: wallets = [] } = useStaffTipWallets(restaurant?.id);
  const { data: tx = [] } = useTipTransactions(restaurant?.id);
  const payout = usePayoutTip(restaurant?.id);

  const [payoutTarget, setPayoutTarget] = useState<StaffTipWallet | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutNote, setPayoutNote] = useState('');

  const totalEarned = wallets.reduce((s, w) => s + Number(w.total_earned), 0);
  const totalBalance = wallets.reduce((s, w) => s + Number(w.balance), 0);

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-GB';

  const handlePayout = async () => {
    if (!payoutTarget) return;
    const amt = parseFloat(payoutAmount);
    if (!amt || amt <= 0) return;
    await payout.mutateAsync({ staff_id: payoutTarget.staff_id, amount: amt, note: payoutNote });
    setPayoutTarget(null); setPayoutAmount(''); setPayoutNote('');
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Heart className="w-6 h-6 text-primary" /> {t('ownerTips.title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('ownerTips.subtitle')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 bg-gradient-to-br from-primary/10 to-primary/5">
          <p className="text-xs text-muted-foreground">{t('ownerTips.totalEarned')}</p>
          <p className="text-2xl font-extrabold">৳{totalEarned.toFixed(2)}</p>
        </Card>
        <Card className="p-4 bg-gradient-to-br from-amber-500/10 to-amber-500/5">
          <p className="text-xs text-muted-foreground">{t('ownerTips.outstanding')}</p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">৳{totalBalance.toFixed(2)}</p>
        </Card>
      </div>

      {wallets.length === 0 && (
        <Card className="p-8 text-center">
          <Wallet className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3">{t('ownerTips.noTips')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ownerTips.noTipsSub')}</p>
        </Card>
      )}

      <div className="grid gap-3">
        {wallets.map((w) => (
          <Card key={w.staff_id} className="p-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">{w.staff_name || t('ownerTips.unknown')}</h3>
                <p className="text-xs text-muted-foreground capitalize">{w.staff_role}</p>
                <div className="flex flex-wrap gap-3 mt-2 text-xs">
                  <span>{t('ownerTips.earned')}: <strong>৳{Number(w.total_earned).toFixed(2)}</strong></span>
                  <span>{t('ownerTips.paidOut')}: <strong>৳{Number(w.total_paid_out).toFixed(2)}</strong></span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{t('ownerTips.balance')}</p>
                <p className={cn('text-2xl font-extrabold', Number(w.balance) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')}>
                  ৳{Number(w.balance).toFixed(2)}
                </p>
                {Number(w.balance) > 0 && (
                  <Button size="sm" className="mt-2 gap-1" onClick={() => { setPayoutTarget(w); setPayoutAmount(String(w.balance)); }}>
                    <Send className="w-3 h-3" /> {t('ownerTips.payoutBtn')}
                  </Button>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>

      {tx.length > 0 && (
        <Card className="p-4">
          <p className="font-bold mb-3">{t('ownerTips.recentTx')}</p>
          <div className="space-y-2">
            {tx.slice(0, 20).map((trow) => {
              const wallet = wallets.find((w) => w.staff_id === trow.staff_id);
              const isPayout = trow.type === 'payout';
              const who = trow.customer_name || trow.customer_phone;
              return (
                <div key={trow.id} className="flex items-center justify-between gap-3 text-sm border-b pb-2 last:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold truncate">
                      {wallet?.staff_name || t('ownerTips.staff')}
                      {!isPayout && who ? <span className="text-muted-foreground font-normal"> ← {who}</span> : null}
                      {isPayout ? <span className="text-muted-foreground font-normal"> · payout</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(trow.created_at).toLocaleString(locale)}
                      {trow.customer_phone && !isPayout ? ` · ${trow.customer_phone}` : ''}
                    </p>
                    {trow.note && <p className="text-xs italic">{trow.note}</p>}
                  </div>
                  <p className={cn('font-bold', !isPayout ? 'text-green-600' : 'text-amber-600')}>
                    {!isPayout ? '+' : '-'}৳{Number(trow.amount).toFixed(2)}
                  </p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Dialog open={!!payoutTarget} onOpenChange={(o) => !o && setPayoutTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('ownerTips.payoutTitle', { name: payoutTarget?.staff_name })}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold">{t('ownerTips.amount')}</label>
              <Input type="number" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">{t('ownerTips.outstandingLabel')}: ৳{Number(payoutTarget?.balance || 0).toFixed(2)}</p>
            </div>
            <div>
              <label className="text-xs font-semibold">{t('ownerTips.noteOptional')}</label>
              <Input value={payoutNote} onChange={(e) => setPayoutNote(e.target.value)} placeholder={t('ownerTips.notePlaceholder')} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayoutTarget(null)}>{t('ownerTips.cancel')}</Button>
            <Button onClick={handlePayout} disabled={payout.isPending}>
              {payout.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : t('ownerTips.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Tips;
