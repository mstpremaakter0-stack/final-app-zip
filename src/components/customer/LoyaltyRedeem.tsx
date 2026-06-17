import { useState, useEffect } from 'react';
import { Coins, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { normalizePhone } from '@/lib/phoneMask';
import { PolicyAgreementNote } from '@/components/PolicyAgreementNote';
import { setStoredCustomerPhone, getStoredCustomerPhone } from '@/hooks/useCustomerProfile';
import { setLoyaltySession, getLoyaltySession, clearLoyaltySession } from '@/hooks/useLoyaltyWallet';
import { useUpdateWalletDates } from '@/hooks/useBirthdayGreetings';
import { Cake, PartyPopper } from 'lucide-react';

interface Props {
  orderTotal: number;
  brandColor: string;
  onApplied: (data: { phone: string; pin: string; points: number; discount: number }) => void;
  applied: { points: number; discount: number } | null;
  onClear: () => void;
}

type CheckResult = {
  success: boolean;
  error?: string;
  balance?: number;
  max_redeemable_points?: number;
  max_discount_amount?: number;
  loyalty_enabled?: boolean;
  earn_percent?: number;
};

export const LoyaltyRedeem = ({ orderTotal, brandColor, onApplied, applied, onClear }: Props) => {
  const { t } = useTranslation();
  const hasSession = !!getLoyaltySession();
  const [open, setOpen] = useState(hasSession);
  const [phone, setPhone] = useState(getStoredCustomerPhone() || '');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState<'phone' | 'pin' | 'redeem' | 'forgot'>('phone');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<CheckResult | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [isNew, setIsNew] = useState(false);
  const [editingPhone, setEditingPhone] = useState(!getStoredCustomerPhone());
  const [forgotPin, setForgotPin] = useState('');
  const [forgotPin2, setForgotPin2] = useState('');
  const [dob, setDob] = useState('');
  const [anniversary, setAnniversary] = useState('');
  const [datesSaved, setDatesSaved] = useState(false);
  const updateDates = useUpdateWalletDates();

  useEffect(() => {
    const sess = getLoyaltySession();
    if (sess && !pin) {
      setPhone(sess.phone);
      setPin(sess.pin);
      setEditingPhone(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sess = getLoyaltySession();
    if (open && sess && step === 'phone' && !info && !loading) {
      (async () => {
        setLoading(true);
        const { data: chk } = await supabase.rpc('loyalty_check_redeem', { _phone: sess.phone, _pin: sess.pin, _order_total: orderTotal } as any);
        setLoading(false);
        const c = chk as CheckResult;
        if (c?.success) {
          setInfo(c);
          setRedeemPoints(c.max_redeemable_points || 0);
          setStep('redeem');
        } else {
          clearLoyaltySession();
          setPin('');
        }
      })();
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const verifyAccount = async () => {
    const digits = normalizePhone(phone);
    if (digits.length < 10) return toast({ title: t('loyaltyR.phoneInvalid'), variant: 'destructive' });
    if (!/^\d{4}$/.test(pin)) return toast({ title: t('loyaltyR.pinFormat'), variant: 'destructive' });
    setLoading(true);
    const { data, error } = await supabase.rpc('loyalty_register_or_login', {
      _phone: digits,
      _pin: pin,
    } as any);
    setLoading(false);
    const res = data as { success: boolean; error?: string; message?: string; created?: boolean; is_new?: boolean };
    if (error || !res?.success) {
      const msg =
        res?.error === 'wallet_exists'
          ? (res.message || t('loyaltyR.walletExists'))
          : res?.error === 'invalid_pin'
          ? t('loyaltyR.pinFormat')
          : res?.error === 'invalid_phone'
          ? t('loyaltyR.phoneInvalid')
          : (res?.message || res?.error || error?.message || 'Try again');
      return toast({ title: t('loyaltyR.loginFailed'), description: msg, variant: 'destructive' });
    }
    setIsNew(!!(res.created || res.is_new));
    setStoredCustomerPhone(digits);
    setLoyaltySession(digits, pin);
    setEditingPhone(false);
    const { data: chk } = await supabase.rpc('loyalty_check_redeem', { _phone: digits, _pin: pin, _order_total: orderTotal });
    const c = chk as CheckResult;
    setInfo(c);
    setRedeemPoints(c.max_redeemable_points || 0);
    setStep('redeem');
  };

  const apply = () => {
    if (!info || !info.max_redeemable_points) return;
    if (redeemPoints < 1) return;
    if (redeemPoints > (info.max_redeemable_points || 0)) return toast({ title: t('loyaltyR.tooManyPoints'), variant: 'destructive' });
    onApplied({ phone: normalizePhone(phone), pin, points: redeemPoints, discount: redeemPoints });
    setOpen(false);
    toast({ title: t('loyaltyR.pointsApplied'), description: `${redeemPoints} points = ৳${redeemPoints} discount` });
  };

  const resetPin = async () => {
    const digits = normalizePhone(phone);
    if (digits.length < 10) return toast({ title: t('loyaltyR.phoneInvalid'), variant: 'destructive' });
    if (!/^\d{4}$/.test(forgotPin)) return toast({ title: t('loyaltyR.pin4'), variant: 'destructive' });
    if (forgotPin !== forgotPin2) return toast({ title: t('loyaltyR.pinMismatch'), variant: 'destructive' });
    setLoading(true);
    const { data, error } = await supabase.rpc('loyalty_reset_pin' as any, { _phone: digits, _new_pin: forgotPin } as any);
    setLoading(false);
    const res = data as { success: boolean; error?: string; message?: string };
    if (error || !res?.success) {
      return toast({ title: t('loyaltyR.pinResetFailed'), description: res?.message || res?.error || error?.message || 'Try again', variant: 'destructive' });
    }
    setStoredCustomerPhone(digits);
    setPin(forgotPin);
    setForgotPin('');
    setForgotPin2('');
    setStep('phone');
    toast({ title: t('loyaltyR.pinResetOk'), description: t('loyaltyR.pinResetOkDesc') });
  };

  if (applied) {
    return (
      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4" style={{ color: brandColor }} />
          <div>
            <p className="text-sm font-bold">{t('loyaltyR.pointsUsed', { points: applied.points })}</p>
            <p className="text-xs text-muted-foreground">{t('loyaltyR.discountLine', { amount: applied.discount.toFixed(2) })}</p>
          </div>
        </div>
        <button onClick={onClear} className="p-1 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-start gap-3 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-3 hover:bg-primary/10 transition text-left"
      >
        <Coins className="w-5 h-5 mt-0.5 shrink-0" style={{ color: brandColor }} />
        <div className="flex-1">
          <p className="text-sm font-bold">{t('loyaltyR.cardTitle')}</p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
            {t('loyaltyR.why1')} · {t('loyaltyR.why2')} · {t('loyaltyR.why3')}
          </p>
        </div>
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm flex items-center gap-2">
          <Coins className="w-4 h-4" style={{ color: brandColor }} /> {t('loyaltyR.walletTitle')}
        </h3>
        <button onClick={() => { setOpen(false); setStep('phone'); setInfo(null); setEditingPhone(!getStoredCustomerPhone()); }}><X className="w-4 h-4 text-muted-foreground" /></button>
      </div>

      {step === 'forgot' && (
        <div className="space-y-2">
          <div className="rounded-xl border border-amber-300/40 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs">
            <p className="font-bold text-foreground mb-0.5">{t('loyaltyR.forgotTitle')}</p>
            <p className="text-muted-foreground">{t('loyaltyR.forgotDesc')}</p>
          </div>
          <div>
            <Label className="text-xs">{t('loyaltyR.phoneLabel')}</Label>
            <Input inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
          </div>
          <div>
            <Label className="text-xs">{t('loyaltyR.newPinLabel')}</Label>
            <Input inputMode="numeric" maxLength={4} value={forgotPin} onChange={(e) => setForgotPin(e.target.value.replace(/\D/g, ''))} placeholder={t('loyaltyR.newPinPh')} />
          </div>
          <div>
            <Label className="text-xs">{t('loyaltyR.confirmPinLabel')}</Label>
            <Input inputMode="numeric" maxLength={4} value={forgotPin2} onChange={(e) => setForgotPin2(e.target.value.replace(/\D/g, ''))} placeholder={t('loyaltyR.confirmPinPh')} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => { setStep('phone'); setForgotPin(''); setForgotPin2(''); }}>{t('loyaltyR.cancel')}</Button>
            <Button onClick={resetPin} disabled={loading} className="flex-1" style={{ backgroundColor: brandColor }}>
              {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('loyaltyR.resetting')}</> : t('loyaltyR.setNewPin')}
            </Button>
          </div>
        </div>
      )}

      {(step === 'phone' || step === 'pin') && (
        <>
          <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 text-xs leading-relaxed">
            <p className="font-bold text-foreground mb-1">{t('loyaltyR.whyTitle')}</p>
            <ul className="space-y-0.5 text-muted-foreground">
              <li>{t('loyaltyR.why1')}</li>
              <li>{t('loyaltyR.why2')}</li>
              <li>{t('loyaltyR.why3')}</li>
            </ul>
          </div>
          {editingPhone ? (
            <div>
              <Label className="text-xs">{t('loyaltyR.phoneRequired')} <span className="text-destructive">*</span></Label>
              <Input inputMode="numeric" placeholder={t('loyaltyR.phonePlaceholder')} value={phone} onChange={(e) => setPhone(e.target.value)} />
              <p className="mt-1 text-[10px] text-muted-foreground">{t('loyaltyR.phoneHelp')}</p>
              <PolicyAgreementNote action={t('loyaltyR.agreementAction')} className="mt-1.5" />
            </div>
          ) : (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-muted-foreground">{t('loyaltyR.savedPhone')}</p>
                  <p className="text-sm font-semibold">{phone}</p>
                </div>
                <button type="button" onClick={() => setEditingPhone(true)} className="text-xs font-semibold text-primary">
                  {t('loyaltyR.changeNumber')}
                </button>
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">{t('loyaltyR.savedHint')}</p>
            </div>
          )}
          <div>
            <Label className="text-xs">{t('loyaltyR.pinLabel')} <span className="text-destructive">*</span> <span className="text-muted-foreground">{t('loyaltyR.pinHint')}</span></Label>
            <Input inputMode="numeric" maxLength={4} placeholder={t('loyaltyR.pinPh')} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
            <button type="button" onClick={() => setStep('forgot')} className="mt-1 text-[11px] font-semibold text-primary underline">
              {t('loyaltyR.forgotLink')}
            </button>
          </div>
          <Button onClick={verifyAccount} disabled={loading} className="w-full" style={{ backgroundColor: brandColor }}>
            {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('loyaltyR.checking')}</> : t('loyaltyR.openWallet')}
          </Button>
          <p className="text-[10px] text-muted-foreground text-center">{t('loyaltyR.newAcctHint')}</p>
        </>
      )}

      {step === 'redeem' && info && (
        <>
          {isNew && (
            <p className="text-xs bg-primary/10 rounded-lg p-2">{t('loyaltyR.welcomeNew', { percent: info.earn_percent || 2 })}</p>
          )}
          {isNew && !datesSaved && (
            <div className="rounded-xl border-2 border-dashed border-pink-300 bg-pink-50/50 dark:bg-pink-950/10 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <Cake className="w-4 h-4 text-pink-500" />
                <p className="text-xs font-extrabold text-foreground">{t('loyaltyR.specialDaysTitle')}</p>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">
                {t('loyaltyR.specialDaysDesc')}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[10px] flex items-center gap-1"><Cake className="w-3 h-3" /> {t('loyaltyR.birthday')}</Label>
                  <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <Label className="text-[10px] flex items-center gap-1"><PartyPopper className="w-3 h-3" /> {t('loyaltyR.anniversary')}</Label>
                  <Input type="date" value={anniversary} onChange={(e) => setAnniversary(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="flex-1 h-8 text-xs" onClick={() => setDatesSaved(true)}>{t('loyaltyR.skip')}</Button>
                <Button
                  size="sm"
                  className="flex-1 h-8 text-xs"
                  style={{ backgroundColor: brandColor }}
                  disabled={updateDates.isPending || (!dob && !anniversary)}
                  onClick={async () => {
                    await updateDates.mutateAsync({ phone: normalizePhone(phone), dob: dob || null, anniversary: anniversary || null });
                    setDatesSaved(true);
                    toast({ title: t('loyaltyR.thanks'), description: t('loyaltyR.thanksDesc') });
                  }}
                >
                  {updateDates.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : t('loyaltyR.save')}
                </Button>
              </div>
            </div>
          )}
          <div className="bg-muted/50 rounded-lg p-3 text-sm">
            <div className="flex justify-between mb-1"><span>{t('loyaltyR.totalPoints')}</span><strong>{info.balance ?? 0} pts</strong></div>
            <div className="flex justify-between text-xs text-muted-foreground"><span>{t('loyaltyR.maxThisOrder')}</span><strong>{info.max_redeemable_points ?? 0} pts (−৳{info.max_discount_amount ?? 0})</strong></div>
          </div>
          {(info.max_redeemable_points ?? 0) > 0 ? (
            <>
              <div>
                <Label className="text-xs">{t('loyaltyR.howManyPoints')}</Label>
                <Input type="number" min={0} max={info.max_redeemable_points} value={redeemPoints} onChange={(e) => setRedeemPoints(Number(e.target.value) || 0)} />
              </div>
              <Button onClick={apply} className="w-full" style={{ backgroundColor: brandColor }}>
                {t('loyaltyR.applyDiscount', { amount: redeemPoints })}
              </Button>
            </>
          ) : (
            <p className="text-xs text-muted-foreground text-center py-2">
              {(info.balance ?? 0) === 0 ? t('loyaltyR.noPoints') : t('loyaltyR.notRedeemable')}
            </p>
          )}
        </>
      )}
    </div>
  );
};
