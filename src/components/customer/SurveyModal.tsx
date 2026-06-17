import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { X, Send, Copy, Sparkles, Gift, Download, Star, ExternalLink, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';
import { toast } from '@/hooks/use-toast';
import { buildGoogleReviewUrl, buildGoogleReviewFallbackUrl, isLikelyValidPlaceId } from '@/lib/googleReview';

interface Props {
  open: boolean;
  orderId: string | null;
  restaurantId: string;
  restaurantName?: string;
  restaurantSlug?: string | null;
  brandColor: string;
  customerPhone?: string | null;
  googlePlaceId?: string | null;
  googleReviewRequired?: boolean;
  onClose: () => void;
}

interface RewardResult {
  success: boolean;
  code: string;
  reward_label: string;
  discount_percent: number;
  expires_in_days: number;
}

interface SurveyConfig {
  enabled: boolean;
  q1: string; q2: string; q3: string; q4: string; q5: string;
}

const EMOJIS = ['🍽️', '🤵', '✨', '💰', '🙌'];

export const SurveyModal = ({ open, orderId, restaurantId, restaurantName, restaurantSlug, brandColor, customerPhone, googlePlaceId, googleReviewRequired, onClose }: Props) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reward, setReward] = useState<RewardResult | null>(null);
  const [reviewClicked, setReviewClicked] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const { data: config } = useQuery({
    queryKey: ['survey-config', restaurantId],
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('get_survey_config', { _restaurant_id: restaurantId });
      return data as SurveyConfig;
    },
    enabled: open && !!restaurantId,
  });

  const questions = [
    { key: 'q1' as const, label: config?.q1 || t('surveyM.q1Default'), emoji: EMOJIS[0] },
    { key: 'q2' as const, label: config?.q2 || t('surveyM.q2Default'), emoji: EMOJIS[1] },
    { key: 'q3' as const, label: config?.q3 || t('surveyM.q3Default'), emoji: EMOJIS[2] },
    { key: 'q4' as const, label: config?.q4 || t('surveyM.q4Default'), emoji: EMOJIS[3] },
    { key: 'q5' as const, label: config?.q5 || t('surveyM.q5Default'), emoji: EMOJIS[4] },
  ];

  useEffect(() => {
    if (!open) {
      setStep(0); setAnswers({}); setComment(''); setReward(null); setReviewClicked(false);
    }
  }, [open]);

  if (!open) return null;

  if (config && config.enabled === false) {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center" onClick={onClose}>
        <div className="w-full max-w-md bg-card rounded-t-3xl p-6 text-center" onClick={(e) => e.stopPropagation()}>
          <div className="text-4xl mb-2">🙏</div>
          <p className="font-bold">{t('surveyM.disabledTitle')}</p>
          <Button className="mt-4 w-full" onClick={onClose}>{t('surveyM.ok')}</Button>
        </div>
      </div>
    );
  }

  const setRating = (key: string, value: number) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    if (step < questions.length - 1) setTimeout(() => setStep((s) => s + 1), 200);
  };

  const submit = async () => {
    if (Object.keys(answers).length < 5) {
      return toast({ title: t('surveyM.answerAll'), variant: 'destructive' });
    }
    setSubmitting(true);
    const { data, error } = await (supabase as any).rpc('submit_survey_and_issue_coupon', {
      _restaurant_id: restaurantId,
      _order_id: orderId,
      _device_id: getDeviceId(),
      _customer_phone: customerPhone || null,
      _q1: answers.q1, _q2: answers.q2, _q3: answers.q3, _q4: answers.q4, _q5: answers.q5,
      _comment: comment.trim() || null,
    });
    setSubmitting(false);
    if (error || !data?.success) {
      const msg = data?.error === 'already_submitted'
        ? t('surveyM.alreadySubmitted')
        : data?.error === 'survey_disabled'
        ? t('surveyM.surveyDisabled')
        : (error?.message || t('surveyM.submitFailed'));
      return toast({ title: msg, variant: 'destructive' });
    }
    setReward(data as RewardResult);
  };

  const copyCode = () => {
    if (!reward) return;
    navigator.clipboard?.writeText(reward.code).then(
      () => toast({ title: t('surveyM.copied'), description: reward.code }),
      () => toast({ title: reward.code }),
    );
  };

  const downloadGiftCard = async () => {
    if (!reward) return;
    // Render gift card as PNG via canvas
    const canvas = document.createElement('canvas');
    const W = 1080, H = 600;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, brandColor);
    grad.addColorStop(1, brandColor + 'cc');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // Decorative circles
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.arc(W - 80, 80, 180, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(60, H - 60, 140, 0, Math.PI * 2); ctx.fill();
    // Inner card
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    const pad = 50;
    ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
    // Title
    ctx.fillStyle = brandColor;
    ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎁  SURPRISE GIFT CARD  🎁', W / 2, 140);
    // Restaurant name
    ctx.fillStyle = '#222';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(restaurantName || 'Restaurant', W / 2, 195);
    // Reward
    ctx.fillStyle = brandColor;
    ctx.font = 'bold 56px system-ui, -apple-system, sans-serif';
    ctx.fillText(reward.reward_label, W / 2, 295);
    // Code box
    ctx.strokeStyle = brandColor;
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(W / 2 - 250, 340, 500, 100);
    ctx.setLineDash([]);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 60px ui-monospace, monospace';
    ctx.fillText(reward.code, W / 2, 408);
    // Footer
    ctx.fillStyle = '#666';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`${reward.expires_in_days} দিন valid · পরের অর্ডারে staff কে দেখান`, W / 2, 490);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = brandColor;
    ctx.fillText('Powered by Flavor!', W / 2, 525);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gift-card-${reward.code}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: t('surveyM.downloaded') });
    }, 'image/png');
  };

  const current = questions[step];
  const allAnswered = Object.keys(answers).length === 5;
  const showCommentStep = allAnswered && !reward;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end justify-center" onClick={onClose}>
      <div
        className="w-full max-w-md bg-card rounded-t-3xl p-5 animate-in slide-in-from-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {!reward ? (
          <>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4" style={{ color: brandColor }} />
                <h3 className="font-extrabold text-base">{t('surveyM.header')}</h3>
              </div>
              <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>

            <div className="flex gap-1.5 mb-4">
              {questions.map((q, i) => (
                <div
                  key={i}
                  className="flex-1 h-1.5 rounded-full transition-colors"
                  style={{ background: i <= step || answers[q.key] ? brandColor : 'hsl(var(--muted))' }}
                />
              ))}
            </div>

            {!showCommentStep ? (
              <div className="text-center py-4">
                <div className="text-4xl mb-2">{current.emoji}</div>
                <p className="font-bold text-base mb-1">{current.label}</p>
                <p className="text-xs text-muted-foreground mb-5">{t('surveyM.question')} {step + 1} / {questions.length}</p>

                <div className="flex justify-center gap-2 mb-4">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const selected = answers[current.key] === n;
                    return (
                      <button
                        key={n}
                        onClick={() => setRating(current.key, n)}
                        className="w-12 h-12 rounded-full font-extrabold text-lg border-2 transition-transform active:scale-95"
                        style={{
                          borderColor: brandColor,
                          background: selected ? brandColor : 'transparent',
                          color: selected ? '#fff' : brandColor,
                        }}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[11px] text-muted-foreground px-2">
                  <span>{t('surveyM.bad')}</span>
                  <span>{t('surveyM.great')}</span>
                </div>

                {step > 0 && (
                  <button onClick={() => setStep(step - 1)} className="text-xs text-muted-foreground mt-4 hover:text-foreground">
                    {t('surveyM.prev')}
                  </button>
                )}
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold mb-2">{t('surveyM.commentLabel')}</p>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t('surveyM.commentPlaceholder')}
                  rows={3}
                  maxLength={500}
                  className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 resize-none"
                  style={{ outlineColor: brandColor }}
                />
                <Button
                  className="w-full mt-3 h-12 text-white font-bold"
                  style={{ backgroundColor: brandColor }}
                  disabled={submitting}
                  onClick={submit}
                >
                  <Send className="w-4 h-4 mr-2" />
                  {submitting ? t('surveyM.submitting') : t('surveyM.submit')}
                </Button>
              </div>
            )}
          </>
        ) : (() => {
          const reviewUrl = isLikelyValidPlaceId(googlePlaceId)
            ? buildGoogleReviewUrl(googlePlaceId!)
            : buildGoogleReviewFallbackUrl({ restaurantName, slug: restaurantSlug });
          const giftLocked = !!googleReviewRequired && !reviewClicked;

          const openReview = () => {
            window.open(reviewUrl, '_blank', 'noopener,noreferrer');
            setReviewClicked(true);
          };

          return (
            <div className="text-center py-4">
              <div className="text-5xl mb-2">🎉</div>
              <h3 className="font-extrabold text-xl mb-1">{t('surveyM.giftTitle')}</h3>
              <p className="text-sm text-muted-foreground mb-4">{t('surveyM.thanksFeedback')}</p>

              {/* Google Review CTA — required if owner enabled it */}
              <div
                className="rounded-2xl p-3 mb-3 text-left"
                style={{
                  background: giftLocked ? `${brandColor}14` : 'hsl(var(--muted) / 0.4)',
                  border: `1.5px ${giftLocked ? 'solid' : 'dashed'} ${brandColor}`,
                }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="shrink-0 mt-0.5">
                    {reviewClicked
                      ? <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      : <Star className="w-5 h-5" style={{ color: brandColor, fill: brandColor }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-sm leading-tight">
                      {reviewClicked
                        ? t('surveyM.reviewUnlocked')
                        : (giftLocked
                          ? t('surveyM.reviewRequired')
                          : t('surveyM.reviewOptional'))}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                      {reviewClicked
                        ? t('surveyM.showStaff')
                        : t('surveyM.reviewHint')}
                    </p>
                  </div>
                </div>
                {!reviewClicked && (
                  <Button
                    className="w-full mt-2.5 h-10 text-white font-bold"
                    style={{ backgroundColor: brandColor }}
                    onClick={openReview}
                  >
                    <ExternalLink className="w-4 h-4 mr-2" />
                    {t('surveyM.leaveReview')}
                  </Button>
                )}
              </div>

              {/* Gift card — visually locked when required + not clicked */}
              <div
                ref={cardRef}
                className={`rounded-2xl border-2 border-dashed p-4 mb-4 transition-all ${giftLocked ? 'opacity-40 blur-[2px] pointer-events-none select-none' : ''}`}
                style={{ borderColor: brandColor, background: `${brandColor}10` }}
                aria-hidden={giftLocked}
              >
                <div className="flex items-center justify-center gap-2 mb-2">
                  <Gift className="w-5 h-5" style={{ color: brandColor }} />
                  <p className="text-sm font-extrabold" style={{ color: brandColor }}>
                    {reward.reward_label}
                  </p>
                </div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t('surveyM.yourCoupon')}</p>
                <button onClick={copyCode} className="flex items-center justify-center gap-2 w-full mt-1" disabled={giftLocked}>
                  <span className="text-2xl font-extrabold tracking-wider">{reward.code}</span>
                  <Copy className="w-4 h-4 text-muted-foreground" />
                </button>
                <p className="text-xs text-muted-foreground mt-2">
                  {t('surveyM.validDays', { days: reward.expires_in_days })}
                </p>
              </div>

              <Button
                className="w-full h-12 text-white font-bold mb-2"
                style={{ backgroundColor: brandColor }}
                onClick={downloadGiftCard}
                disabled={giftLocked}
              >
                <Download className="w-4 h-4 mr-2" />
                {giftLocked ? t('surveyM.downloadLocked') : t('surveyM.downloadGift')}
              </Button>
              <Button variant="outline" className="w-full h-10" onClick={onClose}>
                {t('surveyM.done')}
              </Button>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
