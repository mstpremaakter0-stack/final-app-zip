import { useEffect, useState } from 'react';
import { Star, X, Send, ExternalLink, Gift, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';
import { toast } from '@/hooks/use-toast';
import { reviewCommentSchema } from '@/lib/sanitize';
import { buildGoogleReviewFallbackUrl, buildGoogleReviewUrl } from '@/lib/googleReview';

interface Props {
  open: boolean;
  orderId: string | null;
  restaurantId: string;
  brandColor: string;
  googlePlaceId?: string | null;
  googleThreshold?: number | null;
  restaurantName?: string | null;
  restaurantSlug?: string | null;
  onClose: () => void;
  onSubmitted?: () => void;
}

export const ReviewModal = ({
  open,
  orderId,
  restaurantId,
  brandColor,
  googlePlaceId,
  googleThreshold,
  restaurantName,
  restaurantSlug,
  onClose,
  onSubmitted,
}: Props) => {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showGoogleStep, setShowGoogleStep] = useState(false);
  const [countdown, setCountdown] = useState(4);
  const [rewardCode, setRewardCode] = useState<string | null>(null);
  const [rewardPercent, setRewardPercent] = useState<number>(10);
  const googleReviewUrl = googlePlaceId
    ? buildGoogleReviewUrl(googlePlaceId)
    : buildGoogleReviewFallbackUrl({ restaurantName, slug: restaurantSlug });

  // Auto-redirect countdown for Google step
  useEffect(() => {
    if (!showGoogleStep) return;
    if (countdown <= 0) {
      if (googleReviewUrl) window.location.assign(googleReviewUrl);
      finishAndClose();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGoogleStep, countdown, googleReviewUrl]);

  if (!open || !orderId) return null;

  const finishAndClose = () => {
    setRating(0);
    setComment('');
    setHover(0);
    setShowGoogleStep(false);
    setCountdown(4);
    setRewardCode(null);
    onSubmitted?.();
    onClose();
  };

  const generateCouponCode = () => {
    const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `THX-${rand}`;
  };

  const submit = async () => {
    if (rating < 1) return toast({ title: 'অনুগ্রহ করে rating দিন', variant: 'destructive' });
    const parsed = reviewCommentSchema.safeParse(comment);
    if (!parsed.success) {
      return toast({ title: parsed.error.issues[0]?.message ?? 'Invalid input', variant: 'destructive' });
    }
    const cleanComment = parsed.data;
    const reviewId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined;
    setSubmitting(true);
    const { error } = await supabase
      .from('customer_reviews')
      .insert({
        ...(reviewId ? { id: reviewId } : {}),
        order_id: orderId,
        restaurant_id: restaurantId,
        device_id: getDeviceId(),
        rating,
        comment: cleanComment || null,
      })
    setSubmitting(false);
    if (!error && reviewId) {
      supabase.functions.invoke('analyze-review-sentiment', { body: { review_id: reviewId } }).catch(() => {});
    }
    if (error) {
      const dup = error.message?.includes('duplicate') || error.code === '23505';
      return toast({
        title: dup ? 'আপনি এই order এ আগেই review দিয়েছেন' : 'Submit failed',
        description: dup ? undefined : error.message,
        variant: 'destructive',
      });
    }
    // Award reward coupon (10% off, expires 30 days)
    const code = generateCouponCode();
    const percent = 10;
    if (reviewId) {
      const { error: rwErr } = await supabase.from('review_rewards').insert({
        restaurant_id: restaurantId,
        review_id: reviewId,
        device_id: getDeviceId(),
        code,
        discount_percent: percent,
      });
      if (!rwErr) {
        setRewardCode(code);
        setRewardPercent(percent);
      }
    }
    // High rating → also offer Google review step (after reward shown)
    const threshold = googleThreshold ?? 5;
    if (rating >= threshold) {
      setShowGoogleStep(true);
      return;
    }
    // Low rating: stay on reward screen so they see the coupon
    if (!reviewId) {
      toast({ title: '⭐ Review submitted!', description: 'ধন্যবাদ আপনার feedback এর জন্য।' });
      finishAndClose();
    }
  };

  const copyCode = () => {
    if (!rewardCode) return;
    navigator.clipboard?.writeText(rewardCode).then(
      () => toast({ title: 'Copied!', description: rewardCode }),
      () => toast({ title: rewardCode }),
    );
  };

  const openGoogleNow = () => {
    if (googleReviewUrl) window.open(googleReviewUrl, '_blank', 'noopener,noreferrer');
    finishAndClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={onClose}>
      <div
        className="w-full max-w-md bg-card rounded-t-3xl p-5 animate-in slide-in-from-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        {!showGoogleStep && !rewardCode ? (
          <>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base">আপনার অভিজ্ঞতা কেমন ছিল?</h3>
              <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>

            {/* Incentive teaser */}
            <div
              className="flex items-center gap-2 p-2.5 rounded-xl mb-3 text-xs font-semibold"
              style={{ background: `${brandColor}15`, color: brandColor }}
            >
              <Gift className="w-4 h-4" />
              Review দিন এবং পান <strong>10% off coupon</strong> পরবর্তী order এ!
            </div>

            <div className="flex justify-center gap-2 my-5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onMouseEnter={() => setHover(n)}
                  onMouseLeave={() => setHover(0)}
                  onClick={() => setRating(n)}
                  className="transition-transform active:scale-110"
                >
                  <Star
                    className="w-9 h-9"
                    style={{ color: n <= (hover || rating) ? brandColor : 'hsl(var(--muted-foreground) / 0.3)' }}
                    fill={n <= (hover || rating) ? brandColor : 'transparent'}
                  />
                </button>
              ))}
            </div>

            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="কি ভালো লাগলো, কি খারাপ — share করুন (optional)"
              rows={3}
              maxLength={500}
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 resize-none"
              style={{ outlineColor: brandColor }}
            />

            <Button
              className="w-full mt-3 h-12 text-white font-bold"
              style={{ backgroundColor: brandColor }}
              disabled={submitting || rating < 1}
              onClick={submit}
            >
              <Send className="w-4 h-4 mr-2" />
              {submitting ? 'Submitting...' : 'Submit Review'}
            </Button>
          </>
        ) : showGoogleStep ? (
          <div className="text-center py-4">
            <div className="text-5xl mb-3">🌟</div>
            <h3 className="font-extrabold text-lg mb-1">ধন্যবাদ!</h3>
            {rewardCode && (
              <div className="rounded-2xl border-2 border-dashed p-3 mb-4" style={{ borderColor: brandColor }}>
                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: brandColor }}>আপনার Coupon</p>
                <button onClick={copyCode} className="flex items-center justify-center gap-2 w-full mt-1">
                  <span className="text-2xl font-extrabold tracking-wider">{rewardCode}</span>
                  <Copy className="w-4 h-4 text-muted-foreground" />
                </button>
                <p className="text-xs text-muted-foreground mt-1">{rewardPercent}% off · পরবর্তী order এ ব্যবহার করুন</p>
              </div>
            )}
            <p className="text-sm text-muted-foreground mb-5 px-2">
              আপনার review-টি Google-এও share করুন — এটা আমাদের অনেক help করবে 🙏
            </p>
            <Button
              className="w-full h-12 text-white font-bold mb-2"
              style={{ backgroundColor: brandColor }}
              onClick={openGoogleNow}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Open Google Maps ({countdown}s)
            </Button>
            <button
              onClick={finishAndClose}
              className="w-full text-sm text-muted-foreground py-2 hover:text-foreground transition"
            >
              Skip
            </button>
          </div>
        ) : (
          /* Reward-only screen (low rating) */
          <div className="text-center py-4">
            <div className="text-5xl mb-3">🎁</div>
            <h3 className="font-extrabold text-lg mb-1">ধন্যবাদ আপনার feedback!</h3>
            <p className="text-sm text-muted-foreground mb-4 px-2">
              আপনার মতামত আমাদের improve করতে সাহায্য করবে
            </p>
            <div className="rounded-2xl border-2 border-dashed p-4 mb-4" style={{ borderColor: brandColor }}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: brandColor }}>আপনার Coupon</p>
              <button onClick={copyCode} className="flex items-center justify-center gap-2 w-full mt-1">
                <span className="text-3xl font-extrabold tracking-wider">{rewardCode}</span>
                <Copy className="w-5 h-5 text-muted-foreground" />
              </button>
              <p className="text-xs text-muted-foreground mt-2">
                <strong>{rewardPercent}% off</strong> · পরবর্তী order এ ব্যবহার করুন · 30 দিন valid
              </p>
            </div>
            <Button
              className="w-full h-12 text-white font-bold"
              style={{ backgroundColor: brandColor }}
              onClick={finishAndClose}
            >
              Done
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
