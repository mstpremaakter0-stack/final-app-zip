import { useState, useEffect } from 'react';
import { Gift, Sparkles, Check, X, Ticket, Star, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActiveRewards, type ActiveReward } from '@/hooks/useActiveRewards';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

interface Props {
  restaurantId: string;
  phone?: string;
  subtotal: number;
  brandColor: string;
  applied: { code: string; discount: number; source: 'review' | 'spin' | 'survey' } | null;
  onApply: (r: { code: string; discount: number; source: 'review' | 'spin' | 'survey' }) => void;
  onClear: () => void;
}

const daysUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));

const sourceIcon = (source: 'review' | 'spin' | 'survey') => {
  if (source === 'spin') return <Sparkles className="w-3.5 h-3.5" />;
  if (source === 'survey') return <MessageSquare className="w-3.5 h-3.5" />;
  return <Star className="w-3.5 h-3.5" />;
};

const sourceLabel = (source: 'review' | 'spin' | 'survey', t: (k: string) => string) => {
  if (source === 'spin') return t('rewardCoupon.spinPrize');
  if (source === 'survey') return 'Survey Reward';
  return t('rewardCoupon.reviewReward');
};

export const RewardCouponInput = ({ restaurantId, phone, subtotal, brandColor, applied, onApply, onClear }: Props) => {
  const { t } = useTranslation();
  const { data: rewards = [], isLoading } = useActiveRewards(restaurantId, phone);
  const [autoSuggested, setAutoSuggested] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [validating, setValidating] = useState(false);

  const ERROR_MESSAGES: Record<string, string> = {
    empty: t('rewardCoupon.errEmpty'),
    not_found: t('rewardCoupon.errNotFound'),
    not_verified: t('rewardCoupon.errNotVerified'),
    expired: t('rewardCoupon.errExpired'),
    already_redeemed: t('rewardCoupon.errAlreadyRedeemed'),
  };

  useEffect(() => {
    if (autoSuggested || applied || isLoading || rewards.length === 0 || subtotal <= 0) return;
    const best = [...rewards].sort((a, b) => b.discount_percent - a.discount_percent)[0];
    const discount = Math.round(subtotal * best.discount_percent) / 100;
    onApply({ code: best.code, discount, source: best.source });
    setAutoSuggested(true);
    toast({
      title: t('rewardCoupon.autoApplied'),
      description: t('rewardCoupon.autoAppliedDesc', { code: best.code, percent: best.discount_percent, discount: discount.toFixed(2) }),
    });
  }, [rewards, applied, isLoading, subtotal, autoSuggested, onApply, t]);

  const handleApply = (r: ActiveReward) => {
    const discount = Math.round(subtotal * r.discount_percent) / 100;
    onApply({ code: r.code, discount, source: r.source });
    toast({ title: t('rewardCoupon.appliedTitle'), description: `${r.code} · −৳${discount.toFixed(2)}` });
  };

  const handleManualApply = async () => {
    const code = manualCode.trim().toUpperCase();
    if (!code) return toast({ title: ERROR_MESSAGES.empty, variant: 'destructive' });
    if (subtotal <= 0) return toast({ title: t('rewardCoupon.errAddItems'), variant: 'destructive' });

    // 1️⃣ Local wallet match first — covers REW-, SURVEY-, SPIN- codes already loaded
    const localMatch = rewards.find((r) => r.code.toUpperCase() === code);
    if (localMatch) {
      const discount = Math.round(subtotal * localMatch.discount_percent) / 100;
      onApply({ code: localMatch.code, discount, source: localMatch.source });
      setManualCode('');
      toast({
        title: t('rewardCoupon.appliedTitle'),
        description: t('rewardCoupon.autoAppliedDesc', { code: localMatch.code, percent: localMatch.discount_percent, discount: discount.toFixed(2) }),
      });
      return;
    }

    // 2️⃣ Also check surprise_coupons directly (device-bound, not phone-bound)
    const { data: scRow } = await (supabase as any)
      .from('surprise_coupons')
      .select('id, code, discount_percent, expires_at, source, is_redeemed')
      .eq('restaurant_id', restaurantId)
      .ilike('code', code)
      .maybeSingle();
    if (scRow) {
      if (scRow.is_redeemed) return toast({ title: ERROR_MESSAGES.already_redeemed, variant: 'destructive' });
      if (new Date(scRow.expires_at) <= new Date()) return toast({ title: ERROR_MESSAGES.expired, variant: 'destructive' });
      const discount = Math.round(subtotal * Number(scRow.discount_percent)) / 100;
      onApply({ code: scRow.code, discount, source: (scRow.source as 'survey') || 'survey' });
      setManualCode('');
      toast({
        title: t('rewardCoupon.appliedTitle'),
        description: t('rewardCoupon.autoAppliedDesc', { code: scRow.code, percent: scRow.discount_percent, discount: discount.toFixed(2) }),
      });
      return;
    }

    // 3️⃣ Fallback to RPC (handles review_rewards + spin_results server-side)
    setValidating(true);
    const { data, error } = await supabase.rpc('validate_coupon_code' as any, {
      _code: code, _restaurant_id: restaurantId, _subtotal: subtotal,
    });
    setValidating(false);
    if (error) {
      return toast({ title: t('rewardCoupon.errFailed'), description: error.message, variant: 'destructive' });
    }
    const res = data as any;
    if (!res?.success) {
      return toast({
        title: ERROR_MESSAGES[res?.error] || t('rewardCoupon.errGeneric'),
        variant: 'destructive',
      });
    }
    onApply({
      code: res.code,
      discount: Number(res.discount_amount),
      source: (res.source as 'review' | 'spin' | 'survey') || 'review',
    });
    setManualCode('');
    toast({
      title: t('rewardCoupon.appliedTitle'),
      description: t('rewardCoupon.autoAppliedDesc', { code: res.code, percent: res.discount_percent, discount: Number(res.discount_amount).toFixed(2) }),
    });
  };

  return (
    <div
      className="rounded-2xl border-2 p-3 space-y-2.5"
      style={{ borderColor: `${brandColor}66`, background: `${brandColor}0d` }}
    >
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4" style={{ color: brandColor }} />
        <h3 className="text-sm font-bold">{t('rewardCoupon.title')}</h3>
      </div>

      {applied ? (
        <div
          className="flex items-center justify-between gap-2 p-2.5 rounded-xl text-white"
          style={{ background: brandColor }}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold opacity-90 flex items-center gap-1">
              <Check className="w-3 h-3" /> {t('rewardCoupon.applied')}
            </p>
            <p className="font-bold text-sm truncate">
              {applied.code} · −৳{applied.discount.toFixed(2)}
            </p>
          </div>
          <button onClick={onClear} className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 shrink-0" aria-label={t('rewardCoupon.removeAria')}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <>
          {rewards.length > 0 && (
            <div className="space-y-1.5">
              {rewards.map((r) => {
                const discount = Math.round(subtotal * r.discount_percent) / 100;
                const days = daysUntil(r.expires_at);
                return (
                  <button
                    key={r.id}
                    onClick={() => handleApply(r)}
                    disabled={subtotal <= 0}
                    className="w-full flex items-center gap-2 p-2.5 rounded-xl bg-card border border-border text-left active:scale-[0.98] transition disabled:opacity-50"
                  >
                    <Gift className="w-4 h-4 shrink-0" style={{ color: brandColor }} />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm truncate">
                        {r.code} · {r.discount_percent}% off
                      </p>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                        {sourceIcon(r.source)}
                        {sourceLabel(r.source, t)} · {t(days === 1 ? 'rewardCoupon.dayLeft' : 'rewardCoupon.daysLeft', { n: days })}
                        {subtotal > 0 && ` · ${t('rewardCoupon.saveAmount', { n: discount.toFixed(2) })}`}
                      </p>
                    </div>
                    <span
                      className="text-[11px] font-bold px-2.5 py-1 rounded-full text-white shrink-0"
                      style={{ background: brandColor }}
                    >
                      {t('rewardCoupon.apply')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-1">
            <label className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1">
              <Ticket className="w-3 h-3" />
              {t('rewardCoupon.haveCode')}
            </label>
            <div className="flex gap-2">
              <Input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                placeholder="SPIN-XXXXXX / SURVEY-XXXXX / REW-XXXXX"
                className="h-10 text-sm uppercase tracking-wider font-mono"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleManualApply(); } }}
              />
              <Button
                onClick={handleManualApply}
                disabled={validating || !manualCode.trim()}
                className="h-10 shrink-0"
                style={{ background: brandColor }}
              >
                {validating ? t('rewardCoupon.applying') : t('rewardCoupon.apply')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
