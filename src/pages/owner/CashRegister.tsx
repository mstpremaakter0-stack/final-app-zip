import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Banknote, Lock, Unlock, AlertTriangle, TrendingUp, TrendingDown, Plus, Loader2, Receipt, Clock } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import {
  useOpenShift,
  useShiftHistory,
  useShiftMovements,
  useLiveShiftTotals,
  useOpenShiftMutation,
  useCloseShiftMutation,
  useAddMovement,
  CashMovement,
} from '@/hooks/useCashShifts';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

const CashRegister = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-US';
  const { data: restaurant } = useOwnerRestaurant();
  const restId = restaurant?.id;
  const { data: openShift, isLoading } = useOpenShift(restId);
  const { data: history = [] } = useShiftHistory(restId, 20);
  const { data: movements = [] } = useShiftMovements(openShift?.id);
  const { data: live } = useLiveShiftTotals(openShift);

  const openMut = useOpenShiftMutation(restId);
  const closeMut = useCloseShiftMutation(restId);
  const moveMut = useAddMovement(restId);

  const [openingCash, setOpeningCash] = useState('');
  const [openNote, setOpenNote] = useState('');

  const [actualCash, setActualCash] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const [moveType, setMoveType] = useState<CashMovement['type']>('paid_out');
  const [moveAmount, setMoveAmount] = useState('');
  const [moveReason, setMoveReason] = useState('');

  const handleOpen = () => {
    const v = parseFloat(openingCash);
    if (isNaN(v) || v < 0) return;
    openMut.mutate({ openingCash: v, notes: openNote || undefined }, {
      onSuccess: () => { setOpeningCash(''); setOpenNote(''); },
    });
  };

  const handleClose = () => {
    if (!openShift || !live) return;
    const v = parseFloat(actualCash);
    if (isNaN(v) || v < 0) return;
    closeMut.mutate({
      shift: openShift,
      actualCash: v,
      totals: live,
      notes: closeNote || undefined,
    }, {
      onSuccess: () => { setActualCash(''); setCloseNote(''); },
    });
  };

  const handleAddMovement = () => {
    if (!openShift) return;
    const v = parseFloat(moveAmount);
    if (isNaN(v) || v <= 0) return;
    moveMut.mutate({ shiftId: openShift.id, type: moveType, amount: v, reason: moveReason || undefined }, {
      onSuccess: () => { setMoveAmount(''); setMoveReason(''); },
    });
  };

  const variance = live && actualCash ? parseFloat(actualCash) - live.expectedCash : null;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Banknote className="w-6 h-6 text-primary" />
          {t('ownerCash.title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('ownerCash.subtitle')}</p>
      </div>

      {isLoading ? (
        <Card className="p-6 text-center"><Loader2 className="w-5 h-5 mx-auto animate-spin text-primary" /></Card>
      ) : !openShift ? (
        <Card className="p-6 space-y-4 border-2 border-dashed">
          <div className="flex items-center gap-2">
            <Unlock className="w-5 h-5 text-primary" />
            <h2 className="font-bold text-lg">{t('ownerCash.openShiftTitle')}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{t('ownerCash.openShiftHint')}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>{t('ownerCash.openingCashLabel')}</Label>
              <Input type="number" inputMode="decimal" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} placeholder={t('ownerCash.openingCashPlaceholder')} className="h-11 text-lg font-bold" />
            </div>
            <div>
              <Label>{t('ownerCash.noteLabel')}</Label>
              <Input value={openNote} onChange={(e) => setOpenNote(e.target.value)} placeholder={t('ownerCash.notePlaceholder')} className="h-11" />
            </div>
          </div>
          <Button onClick={handleOpen} disabled={openMut.isPending || !openingCash} className="w-full h-12 font-bold text-base">
            {openMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Unlock className="w-4 h-4 mr-2" /> {t('ownerCash.openShiftBtn')}</>}
          </Button>
        </Card>
      ) : (
        <>
          {(() => {
            const hoursOpen = (Date.now() - new Date(openShift.opened_at).getTime()) / 3600000;
            if (hoursOpen < 24) return null;
            const days = Math.floor(hoursOpen / 24);
            const hrs = Math.floor(hoursOpen % 24);
            return (
              <div className="flex items-start gap-3 p-4 rounded-xl border-2 border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                <Clock className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm">⚠️ শিফট {days} দিন {hrs} ঘণ্টা ধরে খোলা!</p>
                  <p className="text-xs mt-0.5 opacity-80">দিনের শেষে শিফট close করুন — না হলে হিসাব সঠিক থাকবে না।</p>
                </div>
              </div>
            );
          })()}
          <Card className="p-5 space-y-4 border-2 border-primary/40 bg-primary/5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
                <span className="font-bold">{t('ownerCash.openShiftBadge')}</span>
                <span className="text-xs text-muted-foreground">{t('ownerCash.openSince')} {new Date(openShift.opened_at).toLocaleString(locale)}</span>
              </div>
              <span className="text-xs text-muted-foreground">{t('ownerCash.opening')}: ৳{Number(openShift.opening_cash).toFixed(2)}</span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
              <Stat label="Cash" value={live?.cash} accent="primary" />
              <Stat label="bKash" value={live?.bkash} />
              <Stat label="Nagad" value={live?.nagad} />
              <Stat label="Card" value={live?.card} />
              <Stat label="Other" value={live?.other} />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm pt-2 border-t border-primary/20">
              <Stat label={t('ownerCash.totalSales')} value={live?.grandTotal} bold />
              <Stat label={t('ownerCash.paidOut')} value={live?.paidOut} negative />
              <Stat label={t('ownerCash.refunds')} value={live?.refunds} negative />
              <Stat label={t('ownerCash.expectedCash')} value={live?.expectedCash} bold accent="primary" />
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <p className="font-bold flex items-center gap-2"><Plus className="w-4 h-4 text-primary" /> {t('ownerCash.drawerEntry')}</p>
            <p className="text-xs text-muted-foreground">{t('ownerCash.drawerEntryHint')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Select value={moveType} onValueChange={(v) => setMoveType(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="paid_out">{t('ownerCash.movePaidOut')}</SelectItem>
                  <SelectItem value="expense">{t('ownerCash.moveExpense')}</SelectItem>
                  <SelectItem value="refund">{t('ownerCash.moveRefund')}</SelectItem>
                  <SelectItem value="cash_drop">{t('ownerCash.moveCashDrop')}</SelectItem>
                  <SelectItem value="other">{t('ownerCash.moveOther')}</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" inputMode="decimal" value={moveAmount} onChange={(e) => setMoveAmount(e.target.value)} placeholder={t('ownerCash.amount')} />
              <Input value={moveReason} onChange={(e) => setMoveReason(e.target.value)} placeholder={t('ownerCash.reason')} className="sm:col-span-1" />
              <Button onClick={handleAddMovement} disabled={moveMut.isPending || !moveAmount}>
                {moveMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : t('ownerCash.add')}
              </Button>
            </div>
            {movements.length > 0 && (
              <div className="pt-2 border-t space-y-1.5 max-h-40 overflow-y-auto">
                {movements.map((m) => (
                  <div key={m.id} className="flex justify-between text-xs">
                    <span className="text-muted-foreground">{new Date(m.created_at).toLocaleTimeString(locale)} · <b className="text-foreground">{m.type}</b> {m.reason && `· ${m.reason}`}</span>
                    <span className="font-bold text-destructive">−৳{Number(m.amount).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4 border-2 border-amber-500/40 bg-amber-500/5">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-600" />
              <h2 className="font-bold text-lg">{t('ownerCash.closeShiftTitle')}</h2>
            </div>
            <p className="text-sm text-muted-foreground">{t('ownerCash.closeShiftHint')}</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label>{t('ownerCash.actualCashLabel')}</Label>
                <Input type="number" inputMode="decimal" value={actualCash} onChange={(e) => setActualCash(e.target.value)} placeholder={t('ownerCash.actualCashPlaceholder')} className="h-11 text-lg font-bold" />
              </div>
              <div>
                <Label>{t('ownerCash.closeNoteLabel')}</Label>
                <Input value={closeNote} onChange={(e) => setCloseNote(e.target.value)} placeholder="..." className="h-11" />
              </div>
            </div>

            {variance !== null && (
              <div className={cn(
                'p-3 rounded-lg border-2 font-bold flex items-center gap-2',
                Math.abs(variance) < 1 ? 'bg-green-500/10 border-green-500/40 text-green-700 dark:text-green-400' :
                variance < -100 ? 'bg-destructive/10 border-destructive text-destructive' :
                variance < 0 ? 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400' :
                'bg-blue-500/10 border-blue-500/40 text-blue-700 dark:text-blue-400'
              )}>
                {variance < 0 ? <TrendingDown className="w-5 h-5" /> : <TrendingUp className="w-5 h-5" />}
                {Math.abs(variance) < 1 ? t('ownerCash.perfectMatch') :
                  variance < 0 ? t('ownerCash.short', { amount: Math.abs(variance).toFixed(2) }) : t('ownerCash.over', { amount: variance.toFixed(2) })}
                {variance < -100 && <span className="ml-auto flex items-center gap-1 text-xs"><AlertTriangle className="w-4 h-4" /> {t('ownerCash.staffLockWarn')}</span>}
              </div>
            )}

            <Button onClick={handleClose} disabled={closeMut.isPending || !actualCash} variant="destructive" className="w-full h-12 font-bold text-base">
              {closeMut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Lock className="w-4 h-4 mr-2" /> {t('ownerCash.closeBtn')}</>}
            </Button>
          </Card>
        </>
      )}

      {history.length > 0 && (
        <Card className="p-4">
          <p className="font-bold mb-3 flex items-center gap-2"><Receipt className="w-4 h-4" /> {t('ownerCash.recentShifts')}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-left">
                <tr>
                  <th className="p-2">{t('ownerCash.thDate')}</th>
                  <th className="p-2">{t('ownerCash.thStatus')}</th>
                  <th className="p-2 text-right">{t('ownerCash.thSales')}</th>
                  <th className="p-2 text-right">{t('ownerCash.thExpected')}</th>
                  <th className="p-2 text-right">{t('ownerCash.thActual')}</th>
                  <th className="p-2 text-right">{t('ownerCash.thVariance')}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => {
                  const v = s.variance != null ? Number(s.variance) : null;
                  return (
                    <tr key={s.id} className="border-t">
                      <td className="p-2">{new Date(s.opened_at).toLocaleDateString(locale)}</td>
                      <td className="p-2"><span className={cn('px-2 py-0.5 rounded-full text-xs font-bold', s.status === 'open' ? 'bg-green-100 text-green-700' : 'bg-secondary')}>{s.status}</span></td>
                      <td className="p-2 text-right">৳{Number(s.total_sales).toFixed(0)}</td>
                      <td className="p-2 text-right">৳{Number(s.expected_cash).toFixed(0)}</td>
                      <td className="p-2 text-right">{s.actual_cash != null ? `৳${Number(s.actual_cash).toFixed(0)}` : '—'}</td>
                      <td className={cn('p-2 text-right font-bold', v == null ? '' : v < -100 ? 'text-destructive' : v < 0 ? 'text-amber-600' : v > 0 ? 'text-blue-600' : 'text-green-600')}>
                        {v != null ? `${v >= 0 ? '+' : ''}৳${v.toFixed(0)}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};

const Stat = ({ label, value, accent, bold, negative }: { label: string; value?: number; accent?: 'primary'; bold?: boolean; negative?: boolean }) => (
  <div className="p-2 rounded-lg bg-background/60 border">
    <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-bold">{label}</p>
    <p className={cn('text-base', bold && 'text-lg font-extrabold', accent === 'primary' && 'text-primary', negative && 'text-destructive')}>
      {negative && '−'}৳{Number(value ?? 0).toFixed(2)}
    </p>
  </div>
);

export default CashRegister;
