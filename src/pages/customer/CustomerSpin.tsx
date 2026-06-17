import { RestaurantTrackingLoader } from '@/components/RestaurantTrackingLoader';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { SpinWheel, WheelSlot } from '@/components/SpinWheel';
import { GiftCard } from '@/components/GiftCard';
import { ShareButton } from '@/components/ShareButton';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { maskPhone } from '@/lib/phoneMask';
import { Upload, Link as LinkIcon, ArrowLeft, Download } from 'lucide-react';
// html2canvas-pro dynamic-imported inside downloadGiftCard below.
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';

const WINNER_COLORS = ['#D6246E', '#F472B6', '#FB923C', '#FACC15'];
const EMPTY_COLORS = ['#475569', '#64748B', '#334155', '#52525B', '#3F3F46', '#27272A'];

type SpinResultSnapshot = {
  id: string;
  customer_phone: string;
  prize_label: string;
  prize_type: string;
  prize_value: number;
  status: 'won' | 'lost' | 'pending_verify' | 'verified' | 'redeemed';
  restaurant_id?: string;
  order_id?: string | null;
  social_post_url?: string | null;
  social_screenshot_url?: string | null;
  created_at?: string;
  verified_at?: string | null;
  redeemed_at?: string | null;
};

const RelativeTime = ({ ts }: { ts: number }) => {
  const { t } = useTranslation();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 15000);
    return () => window.clearInterval(id);
  }, []);
  const diff = Math.max(0, Date.now() - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 5) return <span className="font-medium text-primary">{t('spin.justNow')}</span>;
  if (sec < 60) return <>{t('spin.secAgo', { n: sec })}</>;
  const min = Math.floor(sec / 60);
  if (min < 60) return <>{t('spin.minAgo', { n: min })}</>;
  const hr = Math.floor(min / 60);
  return <>{t('spin.hrAgo', { n: hr })}</>;
};

const CustomerSpin = () => {
  const { t } = useTranslation();
  const { slug, tableNum, resultId } = useParams();
  const [params] = useSearchParams();
  const phone = params.get('p') || '';
  const navigate = useNavigate();
  const location = useLocation();
  const spinEnabled = useServiceEnabled('spin_wheel');

  const [spinning, setSpinning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [landOn, setLandOn] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [postUrl, setPostUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const giftCardRef = useRef<HTMLDivElement>(null);

  const cachedResult = useMemo(() => {
    const fromState = (location.state as { spinResult?: SpinResultSnapshot } | null)?.spinResult;
    if (fromState) return fromState;
    if (!resultId || typeof window === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(`spin_result_${resultId}`);
      return raw ? JSON.parse(raw) as SpinResultSnapshot : null;
    } catch {
      return null;
    }
  }, [location.state, resultId]);

  const { data: dbResult } = useQuery({
    queryKey: ['spin-result', resultId],
    enabled: !!resultId,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from('spin_results')
        .select('id, restaurant_id, order_id, customer_phone, prize_label, prize_type, prize_value, status, social_post_url, social_screenshot_url, created_at, verified_at, redeemed_at')
        .eq('id', resultId!).maybeSingle();
      if (error) {
        console.warn('spin result read failed, using cached result if available', error.message);
        return null;
      }
      return data as SpinResultSnapshot | null;
    },
  });

  const result = dbResult ?? cachedResult;

  useEffect(() => {
    if (!resultId || !result || typeof window === 'undefined') return;
    try { sessionStorage.setItem(`spin_result_${resultId}`, JSON.stringify(result)); } catch {}
  }, [result, resultId]);

  const { data: restaurant } = useQuery({
    queryKey: ['public-restaurant', slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data } = await (supabase as any).from('restaurants_public')
        .select('id, name, slug, primary_color, logo_url, banner_url, tagline, spin_enabled, spin_win_rate, spin_auto_verify')
        .eq('slug', slug!).maybeSingle();
      return data as any;
    },
  });

  const queryClient = useQueryClient();

  // Auto-claim spin prize the moment customer reveals it (when restaurant has auto-verify ON)
  const autoClaimedRef = useRef(false);
  useEffect(() => {
    if (autoClaimedRef.current) return;
    if (!revealed || !result || !resultId) return;
    if (result.status !== 'won') return;
    if (!(restaurant as any)?.spin_auto_verify) return;
    if (result.prize_type === 'empty') return;
    autoClaimedRef.current = true;
    (async () => {
      const { data } = await supabase.rpc('auto_claim_spin' as any, { _result_id: resultId, _phone: phone });
      if ((data as any)?.success) {
        queryClient.invalidateQueries({ queryKey: ['spin-result', resultId] });
        toast({ title: t('spin.couponReady'), description: t('spin.couponReadyDesc') });
      }
    })();
  }, [revealed, result, resultId, restaurant, phone, queryClient]);

  const { data: prizes = [], dataUpdatedAt: prizesUpdatedAt } = useQuery({
    queryKey: ['public-prizes', restaurant?.id],
    enabled: !!restaurant,
    staleTime: 30_000,
    refetchInterval: () => (document.visibilityState === 'visible' ? 60_000 + Math.random() * 5_000 : false),
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
    queryFn: async () => {
      const { data } = await supabase.from('prize_templates')
        .select('id, label, type, value, weight, is_active, restaurant_id, created_at')
        .eq('is_active', true)
        .or(`restaurant_id.is.null,restaurant_id.eq.${restaurant!.id}`);
      return data || [];
    },
  });

  // Track started state for any consumers that need it
  const hasStartedRef = useRef(false);
  useEffect(() => { hasStartedRef.current = hasStarted; }, [hasStarted]);


  const { data: settings } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('platform_settings_public')
        .select('id, app_name, app_tagline, gift_card_tagline, fee_percent')
        .eq('id', 1).maybeSingle();
      return data;
    },
  });

  const wheelConfig = useMemo(() => {
    // Use ALL active admin-defined prize templates (not just 4) so the wheel reflects what super-admin configured.
    const allWinners = prizes.filter((p) => p.type !== 'empty');
    const fillers = ['৫% Off', 'Free Cola', 'Free Mints', '২% Off', 'Free Tissue', '১% Off', 'Free Salad', 'Free Sauce'];
    const isWonResult = result?.status === 'won' || result?.status === 'pending_verify' || result?.status === 'verified' || result?.status === 'redeemed';
    const isLostResult = result?.status === 'lost';

    // Build winner pool — make sure the actual winning prize is included (and listed first)
    let winners = [...allWinners];
    if (isWonResult && result?.prize_label) {
      const matched = allWinners.find((w) => w.label === result.prize_label);
      const actual = matched ?? { label: result.prize_label, type: result.prize_type, value: result.prize_value };
      winners = winners.filter((w) => w.label !== actual.label);
      winners = [actual as typeof allWinners[number], ...winners];
    }

    // Cap winners shown so labels stay readable
    winners = winners.slice(0, 6);

    // Target totalSlots: alternate winner/filler => 2 * winnerCount, min 8, max 12
    const winnerCount = Math.max(winners.length, 1);
    const totalSlots = Math.min(12, Math.max(8, winnerCount * 2));

    const slots: WheelSlot[] = [];
    let targetIndex = 0;

    if (isLostResult && result) {
      // Place the actual "lost" label at a fixed slot, fillers around it
      targetIndex = 2;
      for (let i = 0; i < totalSlots; i++) {
        if (i === targetIndex) {
          slots.push({
            label: result.prize_label,
            color: EMPTY_COLORS[0],
            isWinner: false,
            matchKey: `result-${result.id}`,
          });
        } else {
          slots.push({
            label: fillers[i % fillers.length],
            color: EMPTY_COLORS[(i + 1) % EMPTY_COLORS.length],
            isWinner: false,
            matchKey: `fill-${i}`,
          });
        }
      }
      return { slots, targetIndex };
    }

    // Distribute winners evenly across the wheel (every other slot when possible)
    const step = Math.max(1, Math.floor(totalSlots / winnerCount));
    const winnerPositions = new Set<number>();
    for (let k = 0; k < winnerCount; k++) {
      winnerPositions.add((k * step) % totalSlots);
    }

    let winPtr = 0;
    let fillPtr = 0;
    for (let i = 0; i < totalSlots; i++) {
      if (winnerPositions.has(i) && winners[winPtr]) {
        const current = winners[winPtr];
        const isActual = !!result?.prize_label && current.label === result.prize_label;
        if (isActual) targetIndex = i;
        slots.push({
          label: current.label,
          color: WINNER_COLORS[winPtr % WINNER_COLORS.length],
          isWinner: true,
          matchKey: isActual && result ? `result-${result.id}` : `winner-${current.label}-${i}`,
        });
        winPtr++;
      } else {
        slots.push({
          label: fillers[fillPtr % fillers.length],
          color: EMPTY_COLORS[fillPtr % EMPTY_COLORS.length],
          isWinner: false,
          matchKey: `fill-${i}`,
        });
        fillPtr++;
      }
    }

    return { slots, targetIndex };
  }, [prizes, result]);

  const slots = wheelConfig.slots;

  useEffect(() => {
    if (!result || !slots.length || landOn !== null) return;
    setLandOn(wheelConfig.targetIndex);
  }, [result, slots, landOn, wheelConfig.targetIndex]);

  const startSpin = () => {
    if (hasStarted) return;
    setHasStarted(true);
    setSpinning(true);
  };

  const handleSpinEnd = () => {
    setSpinning(false);
    setRevealed(true);
  };

  const handleScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !resultId) return;
    setUploading(true);
    const path = `${resultId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from('spin-screenshots').upload(path, file, { upsert: true });
    if (error) {
      setUploading(false);
      return toast({ title: t('spin.uploadFailed'), description: error.message, variant: 'destructive' });
    }
    const { data: signed, error: signErr } = await supabase.storage
      .from('spin-screenshots')
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signErr || !signed?.signedUrl) {
      setUploading(false);
      return toast({ title: t('spin.urlGenFailed'), description: signErr?.message, variant: 'destructive' });
    }
    setScreenshotUrl(signed.signedUrl);
    setUploading(false);
    toast({ title: t('spin.screenshotUploaded') });
  };

  const submitClaim = async () => {
    if (!screenshotUrl) return toast({ title: t('spin.uploadScreenshotFirst'), variant: 'destructive' });
    if (!postUrl.trim()) return toast({ title: t('spin.providePostLink'), variant: 'destructive' });
    setSubmitting(true);
    const { data, error } = await supabase.rpc('submit_spin_claim', {
      _result_id: resultId!, _phone: phone, _screenshot_url: screenshotUrl, _post_url: postUrl.trim(),
    });
    setSubmitting(false);
    if (error || !(data as { success?: boolean })?.success) {
      return toast({ title: t('spin.claimFailed'), description: error?.message || t('spin.tryAgain'), variant: 'destructive' });
    }
    const auto = (data as { auto_verified?: boolean })?.auto_verified;
    toast({
      title: auto ? t('spin.autoVerified') : t('spin.claimSubmitted'),
      description: auto ? t('spin.autoVerifiedDesc') : t('spin.claimSubmittedDesc'),
    });
    // Auto-redirect to menu with history sheet open so customer can track order status
    setTimeout(() => navigate(`/r/${slug}/t/${tableNum}?history=1`), 1200);
  };

  const downloadGiftCard = async () => {
    if (!giftCardRef.current) return;
    setDownloading(true);
    const { yieldToMain } = await import('@/lib/pdfProgress');
    try {
      await yieldToMain();
      const { default: html2canvas } = await import('html2canvas-pro');
      await yieldToMain();
      const canvas = await html2canvas(giftCardRef.current, {
        backgroundColor: null,
        scale: 2,
        useCORS: true,
        allowTaint: true,
      });
      await yieldToMain();
      const link = document.createElement('a');
      link.download = `gift-card-${result?.id.slice(0, 8) || 'flavor'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast({ title: t('spin.downloaded') });
    } catch (e) {
      toast({ title: t('spin.downloadFailed'), description: (e as Error).message, variant: 'destructive' });
    }
    setDownloading(false);
  };

  const won = result?.status === 'won' || result?.status === 'pending_verify' || result?.status === 'verified' || result?.status === 'redeemed';
  const claimed = result?.status === 'pending_verify' || result?.status === 'verified' || result?.status === 'redeemed';

  if (!spinEnabled) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="text-center max-w-sm">
          <div className="text-5xl mb-3">🎡</div>
          <h2 className="text-xl font-extrabold mb-2">{t('spin.disabledTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('spin.disabledDesc')}</p>
          <Button className="mt-4" onClick={() => navigate(`/r/${slug}/t/${tableNum}`)}>{t('spin.backToMenu')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-primary/5 max-w-md mx-auto pb-24">
      <RestaurantTrackingLoader restaurantId={(restaurant as any)?.id} />
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg px-4 pt-6 pb-3 flex items-center gap-3">
        <button onClick={() => navigate(`/r/${slug}/t/${tableNum}`)} className="p-1"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold">{t('spin.header')}</h1>
          <p className="text-[11px] text-muted-foreground leading-tight">{t('spin.subheader')}</p>
        </div>
      </div>

      <div className="px-4 pt-4">
        <p className="text-center text-sm text-muted-foreground mb-2">
          {!hasStarted ? t('spin.tapToSpin') : revealed ? t('spin.resultHere') : t('spin.spinningMsg')}
        </p>
        {!hasStarted && (
          <div className="flex flex-col items-center gap-1 mb-4">
            <p className="text-[11px] text-primary/70 flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-primary animate-pulse" />
              {t('spin.live')} · {(() => { const c = prizes.filter((p) => p.type !== 'empty').length; return t(c === 1 ? 'spin.prizeAvailable' : 'spin.prizesAvailable', { count: c }); })()}
            </p>
            {prizesUpdatedAt > 0 && (
              <p className="text-[10px] text-muted-foreground/70">
                {t('spin.wheelRefreshed')} · <RelativeTime ts={prizesUpdatedAt} />
              </p>
            )}
          </div>
        )}

        <div onClick={startSpin} className={!hasStarted ? 'cursor-pointer active:scale-95 transition' : ''}>
          <SpinWheel slots={slots} spinning={spinning} landOn={landOn} onSpinEnd={handleSpinEnd} />
        </div>

        {!hasStarted && (
          <Button onClick={startSpin} className="w-full mt-6 h-14 text-base font-bold rounded-2xl shadow-lg shadow-primary/30">
            {t('spin.spinBtn')}
          </Button>
        )}

        {revealed && result && (
          <div className="mt-8 animate-fade-in">
            {won ? (
              <>
                {(() => {
                  const autoMode = (restaurant as any)?.spin_auto_verify ?? true;
                  const isVerified = result.status === 'verified' || result.status === 'redeemed' || (autoMode && result.status === 'won');
                  const isPending = result.status === 'pending_verify' || (!autoMode && result.status === 'won');
                  return (
                    <div
                      className={`mb-3 flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs font-bold border ${
                        isVerified
                          ? 'bg-green-500/10 border-green-500/40 text-green-700 dark:text-green-300'
                          : isPending
                          ? 'bg-orange-500/10 border-orange-500/40 text-orange-700 dark:text-orange-300'
                          : 'bg-muted border-border text-muted-foreground'
                      }`}
                    >
                      <span className={`size-2 rounded-full ${isVerified ? 'bg-green-500 animate-pulse' : isPending ? 'bg-orange-500 animate-pulse' : 'bg-muted-foreground'}`} />
                      {isVerified
                        ? result.status === 'redeemed'
                          ? t('spin.redeemed')
                          : t('spin.verifiedUseNext')
                        : isPending
                        ? t('spin.notVerifiedYet')
                        : t('spin.statusPrefix') + ' ' + result.status}
                    </div>
                  );
                })()}
                <GiftCard
                  ref={giftCardRef}
                  restaurantName={restaurant?.name || 'Restaurant'}
                  restaurantLogo={restaurant?.logo_url}
                  prizeLabel={result.prize_label}
                  tagline={settings?.gift_card_tagline || t('spin.defaultGiftTagline')}
                  customerPhoneMasked={maskPhone(phone)}
                  resultId={result.id}
                />

                <Button
                  onClick={downloadGiftCard}
                  disabled={downloading}
                  variant="outline"
                  className="w-full mt-3"
                >
                  <Download className="w-4 h-4 mr-2" />
                  {downloading ? t('spin.downloading') : t('spin.downloadGiftCard')}
                </Button>
                {(() => {
                  const autoMode = (restaurant as any)?.spin_auto_verify ?? true;
                  const couponCode = result.id ? `SPIN-${result.id.slice(0, 6).toUpperCase()}` : '';
                  const isPercent = result.prize_type === 'discount_pct' || result.prize_type === 'discount_percent';
                  // Auto-verify mode: simplified — just show coupon
                  if (autoMode && isPercent) {
                    return (
                      <div className="mt-6 bg-card rounded-2xl p-4 border-2 border-primary/30">
                        <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">{t('spin.yourCouponCode')}</p>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <p className="font-extrabold text-2xl tracking-wider text-primary">{couponCode}</p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(couponCode);
                              toast({ title: t('spin.copied') });
                            }}
                          >
                            {t('spin.copy')}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4">
                          {t('spin.couponInstructions')}
                        </p>
                        <div className="flex items-center gap-2 mb-3">
                          <ShareButton
                            text={t('spin.shareWinText', { prize: result.prize_label, restaurant: restaurant?.name || '', code: couponCode })}
                            variant="full"
                            className="flex-1"
                          />
                        </div>
                        <Button onClick={() => navigate(`/r/${slug}/t/${tableNum}`)} className="w-full">
                          {t('spin.backToMenu2')}
                        </Button>
                      </div>
                    );
                  }
                  // Auto-verify ON but non-percent prize (free item / flat) → show coupon + redeem instructions
                  if (autoMode && !isPercent) {
                    return (
                      <div className="mt-6 bg-card rounded-2xl p-4 border-2 border-primary/30">
                        <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">{t('spin.yourReward')}</p>
                        <p className="font-extrabold text-xl mb-3">🎁 {result.prize_label}</p>
                        <p className="text-xs text-muted-foreground mb-4">
                          {t('spin.showAtRestaurant')}
                        </p>
                        <Button onClick={() => navigate(`/r/${slug}/t/${tableNum}`)} className="w-full">
                          {t('spin.backToMenu2')}
                        </Button>
                      </div>
                    );
                  }
                  // Old flow (auto-verify OFF) — keep social-proof claim
                  if (!claimed) {
                    return (
                      <div className="mt-6 bg-card rounded-2xl p-4 border border-border">
                        <h3 className="font-bold mb-2">{t('spin.howToClaim')}</h3>
                        <ol className="text-xs text-muted-foreground mb-4 space-y-1.5 list-decimal list-inside">
                          <li dangerouslySetInnerHTML={{ __html: t('spin.claimStep1') }} />
                          <li dangerouslySetInnerHTML={{ __html: t('spin.claimStep2') }} />
                          <li dangerouslySetInnerHTML={{ __html: t('spin.claimStep3') }} />
                          <li dangerouslySetInnerHTML={{ __html: t('spin.claimStep4') }} />
                          <li dangerouslySetInnerHTML={{ __html: t('spin.claimStep5') }} />
                        </ol>
                        <p className="text-[11px] text-destructive mb-3">
                          {t('spin.noPostNoPrize')}
                        </p>
                        <div className="space-y-3">
                          <ShareButton
                            text={t('spin.shareWinPlain', { prize: result.prize_label, restaurant: restaurant?.name || '' })}
                            variant="full"
                            className="w-full"
                          />
                          <label className="block">
                            <span className="text-xs font-medium block mb-1">{t('spin.uploadScreenshot')}</span>
                            <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-lg cursor-pointer">
                              <Upload className="w-4 h-4" />
                              <span className="text-xs flex-1 truncate">
                                {screenshotUrl ? t('spin.uploaded') : uploading ? t('spin.uploading') : t('spin.chooseImage')}
                              </span>
                              <input type="file" accept="image/*" onChange={handleScreenshot} className="hidden" />
                            </div>
                          </label>
                          <label className="block">
                            <span className="text-xs font-medium block mb-1">{t('spin.providePostLinkLabel')}</span>
                            <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-lg">
                              <LinkIcon className="w-4 h-4" />
                              <input
                                type="url" placeholder="https://..." value={postUrl}
                                onChange={(e) => setPostUrl(e.target.value)}
                                className="flex-1 bg-transparent text-xs outline-none"
                              />
                            </div>
                          </label>
                          <Button onClick={submitClaim} disabled={submitting} className="w-full">
                            {submitting ? t('spin.submitting') : t('spin.submitClaim')}
                          </Button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="mt-6 bg-secondary rounded-2xl p-4 text-center">
                      <p className="font-bold text-sm">
                        {result.status === 'pending_verify' && '⏳ Admin verify korche...'}
                        {result.status === 'verified' && '✅ Verified! Restaurant ke gift card dekhale prize pabe.'}
                        {result.status === 'redeemed' && '🎉 Already redeemed.'}
                      </p>
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="text-center py-8">
                <p className="text-5xl mb-3">😢</p>
                <p className="font-bold text-lg">{result.prize_label}</p>
                <p className="text-sm text-muted-foreground mt-2">{t('spin.tryAgainLater')}</p>
                <div className="mt-6 grid grid-cols-1 gap-3">
                  {result.order_id && (
                    <Button variant="outline" onClick={() => navigate(`/r/${slug}/order/${result.order_id}`)}>{t('spin.trackOrder')}</Button>
                  )}
                  <Button onClick={() => navigate(`/r/${slug}/t/${tableNum}`)}>{t('spin.backToMenu')}</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CustomerSpin;
