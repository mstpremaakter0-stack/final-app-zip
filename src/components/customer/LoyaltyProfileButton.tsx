import React, { useState, forwardRef } from 'react';
import { ArrowLeft, LogOut, Loader2, User as UserIcon, MessageCircle, Gift, Crown, Trophy, Star, Medal, Sparkles, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useLoyaltyWallet } from '@/hooks/useLoyaltyWallet';
import { toast } from '@/hooks/use-toast';
import { MembershipCardsSection } from './MembershipCardsSection';
import { LeaderboardSection } from './LeaderboardSection';

type TierDef = { key: string; labelKey: string; pts: number; color: string; Icon: typeof Star };
const TIERS: TierDef[] = [
  { key: 'bronze', labelKey: 'profile.tierBronze', pts: 0, color: '#b45309', Icon: Star },
  { key: 'silver', labelKey: 'profile.tierSilver', pts: 200, color: '#71717a', Icon: Medal },
  { key: 'gold', labelKey: 'profile.tierGold', pts: 1000, color: '#d97706', Icon: Trophy },
  { key: 'platinum', labelKey: 'profile.tierPlatinum', pts: 5000, color: '#475569', Icon: Crown },
];

const getTier = (earned: number) => {
  let current = TIERS[0];
  for (const t of TIERS) if (earned >= t.pts) current = t;
  return current;
};

const TriggerBtn = forwardRef<HTMLButtonElement, { brandColor: string; balance: number; loggedIn: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>>(
  ({ brandColor, balance, loggedIn, ...props }, ref) => (
    <button
      ref={ref}
      {...props}
      className="relative p-2 rounded-full border-2 transition hover:scale-105"
      style={{ borderColor: brandColor }}
      aria-label="Loyalty account"
    >
      <UserIcon className="w-5 h-5" style={{ color: brandColor }} />
      {loggedIn && balance > 0 && (
        <span
          className="absolute -top-1 -right-1 text-[10px] font-extrabold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center text-white border-2 border-background"
          style={{ backgroundColor: brandColor }}
        >
          {balance}
        </span>
      )}
      {!loggedIn && (
        <span
          className="absolute -top-1 -right-1 w-[10px] h-[10px] rounded-full border-2 border-background"
          style={{ backgroundColor: brandColor }}
        />
      )}
    </button>
  )
);
TriggerBtn.displayName = 'LoyaltyTriggerBtn';

interface Props { brandColor: string; restaurantId?: string }

export const LoyaltyProfileButton = ({ brandColor, restaurantId }: Props) => {
  const { t } = useTranslation();
  const { session, info, loading, refresh, logout } = useLoyaltyWallet();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'deals' | 'benefits'>('deals');

  const loggedIn = !!session;
  const masked = session && session.phone.length > 6
    ? session.phone.slice(0, 3) + 'XXXXX' + session.phone.slice(-3)
    : session?.phone || '';

  const balance = info?.balance ?? 0;
  const earned = info?.total_earned ?? 0;
  const tier = getTier(earned);
  const tierLabel = t(tier.labelKey);
  const tierIdx = TIERS.findIndex(tt => tt.key === tier.key);
  const nextTier = TIERS[tierIdx + 1];
  const progressPct = nextTier
    ? Math.min(100, ((earned - tier.pts) / (nextTier.pts - tier.pts)) * 100)
    : 100;

  return (
    <>
      <TriggerBtn
        brandColor={brandColor}
        balance={balance}
        loggedIn={loggedIn}
        onClick={() => { setOpen(true); if (loggedIn) refresh(); }}
      />

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="p-0 max-w-md mx-auto rounded-t-3xl border-t bg-background max-h-[94vh] flex flex-col"
        >
          <div className="flex items-center gap-3 px-4 pt-4 pb-3 border-b border-border bg-background sticky top-0 z-10">
            <button
              onClick={() => setOpen(false)}
              className="w-9 h-9 rounded-full hover:bg-muted flex items-center justify-center transition"
              aria-label="Close"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-extrabold flex-1">{t('profile.title')}</h2>
            {loggedIn && (
              <button
                onClick={() => { logout(); setOpen(false); toast({ title: t('profile.loggedOut') }); }}
                className="text-xs font-bold text-muted-foreground hover:text-foreground flex items-center gap-1"
                title={t('profile.logout')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 bg-muted/20">
            {loggedIn ? (
              <>
                <div className="relative" style={{ perspective: '1200px' }}>
                  <div
                    className="relative rounded-2xl p-5 overflow-hidden"
                    style={{
                      background: 'linear-gradient(135deg, #fef3c7 0%, #fcd34d 30%, #f59e0b 65%, #b45309 100%)',
                      boxShadow: '0 18px 40px -12px rgba(180, 83, 9, 0.55), 0 6px 14px -4px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -2px 0 rgba(120,53,15,0.2)',
                      transform: 'rotateX(1.5deg)',
                    }}
                  >
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{ background: 'linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.4) 50%, transparent 65%)' }}
                    />
                    <div className="absolute -right-12 -bottom-12 w-44 h-44 rounded-full bg-white/10" />
                    <div className="absolute right-6 -top-8 w-24 h-24 rounded-full bg-white/15" />

                    <div className="relative flex items-start justify-between mb-3">
                      <div className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-yellow-950/85">
                        {t('profile.available')}
                      </div>
                      <div
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-white shadow-md"
                        style={{ background: `linear-gradient(135deg, ${tier.color}, ${tier.color}dd)` }}
                      >
                        <tier.Icon className="w-3 h-3 fill-white" />
                        {tierLabel}
                      </div>
                    </div>

                    <div className="relative flex items-baseline gap-2">
                      <div
                        className="text-6xl font-black leading-none text-yellow-950 tracking-tight"
                        style={{ textShadow: '0 1px 0 rgba(255,255,255,0.5), 0 3px 6px rgba(0,0,0,0.18)' }}
                      >
                        {loading ? <Loader2 className="w-12 h-12 animate-spin" /> : balance.toLocaleString()}
                      </div>
                      <div className="text-sm font-extrabold text-yellow-950/75 pb-1">pts</div>
                    </div>

                    <p className="relative text-xs font-semibold text-yellow-950/80 mt-2 leading-relaxed">
                      {t('profile.estDiscount', { amount: balance })}
                    </p>

                    <div className="relative mt-4 grid grid-cols-2 gap-2">
                      <div className="bg-yellow-950/10 backdrop-blur rounded-lg px-3 py-2 text-center">
                        <div className="text-[9px] uppercase tracking-wider font-bold text-yellow-950/70">{t('profile.earned')}</div>
                        <div className="text-sm font-extrabold text-yellow-950">{earned.toLocaleString()}</div>
                      </div>
                      <div className="bg-yellow-950/10 backdrop-blur rounded-lg px-3 py-2 text-center">
                        <div className="text-[9px] uppercase tracking-wider font-bold text-yellow-950/70">{t('profile.redeemed')}</div>
                        <div className="text-sm font-extrabold text-yellow-950">{(info?.total_redeemed ?? 0).toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                  <div className="absolute inset-x-6 -bottom-2 h-4 bg-black/25 blur-xl rounded-full -z-0" />
                </div>

                <section className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-md"
                      style={{ background: `linear-gradient(135deg, ${tier.color}, ${tier.color}cc)` }}
                    >
                      <tier.Icon className="w-6 h-6 text-white fill-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-muted-foreground">{t('profile.youAre')}</div>
                      <div className="text-base font-extrabold uppercase">{tierLabel} {t('profile.memberSuffix')}</div>
                    </div>
                    <button className="text-[11px] font-bold flex items-center gap-0.5" style={{ color: brandColor }}>
                      {t('profile.history')} <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {TIERS.map((tt) => {
                      const reached = earned >= tt.pts;
                      const isCurrent = tt.key === tier.key;
                      return (
                        <div key={tt.key} className="flex flex-col items-center text-center">
                          <div
                            className="w-12 h-12 rounded-xl flex items-center justify-center mb-1.5 transition-all"
                            style={{
                              background: reached
                                ? `linear-gradient(135deg, ${tt.color}, ${tt.color}cc)`
                                : 'hsl(var(--muted))',
                              boxShadow: isCurrent ? `0 0 0 3px ${tt.color}33, 0 4px 12px ${tt.color}55` : 'none',
                              opacity: reached ? 1 : 0.45,
                            }}
                          >
                            <tt.Icon className={`w-5 h-5 ${reached ? 'text-white fill-white' : 'text-muted-foreground'}`} />
                          </div>
                          <div className={`text-[10px] font-extrabold ${reached ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {t(tt.labelKey)}
                          </div>
                          <div className="text-[9px] text-muted-foreground">{tt.pts} pts</div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all"
                      style={{
                        width: `${nextTier ? ((tierIdx / (TIERS.length - 1)) * 100 + (progressPct / (TIERS.length - 1))) : 100}%`,
                        background: `linear-gradient(90deg, ${TIERS[0].color}, ${tier.color})`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-2 leading-relaxed">
                    {nextTier
                      ? t('profile.needPointsForNext', { points: (nextTier.pts - earned).toLocaleString(), tier: t(nextTier.labelKey) })
                      : t('profile.topTier')}
                  </p>
                </section>

                <section className="rounded-2xl bg-card border border-border overflow-hidden shadow-sm">
                  <div className="flex border-b border-border">
                    {(['deals', 'benefits'] as const).map((tt) => (
                      <button
                        key={tt}
                        onClick={() => setTab(tt)}
                        className="flex-1 py-3 text-sm font-extrabold uppercase tracking-wide relative transition"
                        style={{ color: tab === tt ? brandColor : 'hsl(var(--muted-foreground))' }}
                      >
                        {tt === 'deals' ? t('profile.deals') : t('profile.benefits')}
                        {tab === tt && (
                          <div
                            className="absolute bottom-0 left-1/4 right-1/4 h-0.5 rounded-full"
                            style={{ backgroundColor: brandColor }}
                          />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="p-4">
                    {tab === 'deals' ? (
                      <MembershipCardsSection phone={session?.phone} brandColor={brandColor} />
                    ) : (
                      <ul className="space-y-3">
                        {[
                          { icon: '🪙', title: t('profile.benefit1t'), desc: t('profile.benefit1d') },
                          { icon: '💰', title: t('profile.benefit2t'), desc: t('profile.benefit2d') },
                          { icon: '👑', title: t('profile.benefit3t'), desc: t('profile.benefit3d') },
                          { icon: '🎂', title: t('profile.benefit4t'), desc: t('profile.benefit4d') },
                          { icon: '🔒', title: t('profile.benefit5t'), desc: t('profile.benefit5d') },
                        ].map((b) => (
                          <li key={b.title} className="flex items-start gap-3 p-3 rounded-xl bg-muted/40">
                            <div className="text-2xl">{b.icon}</div>
                            <div className="flex-1">
                              <div className="text-sm font-extrabold">{b.title}</div>
                              <div className="text-xs text-muted-foreground">{b.desc}</div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                <section className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <div className="flex items-center gap-2 mb-3">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-extrabold uppercase tracking-wide">{t('profile.leaderboard')}</h3>
                  </div>
                  <LeaderboardSection phone={session?.phone} brandColor={brandColor} restaurantId={restaurantId} />
                </section>

                <section
                  className="rounded-2xl p-4 text-white shadow-lg relative overflow-hidden"
                  style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}
                >
                  <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10" />
                  <div className="relative flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="text-[10px] uppercase tracking-wider font-bold opacity-90">{t('profile.specialOffer')}</div>
                      <h4 className="text-sm font-extrabold mb-1">{t('profile.whatsappTitle')}</h4>
                      <p className="text-xs leading-relaxed opacity-95 mb-2.5">
                        {t('profile.whatsappDesc')}
                      </p>
                      <a
                        href={`https://wa.me/${session?.phone?.replace(/\D/g, '')}?text=${encodeURIComponent(t('profile.whatsappPrefill'))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 bg-white text-[#128C7E] font-bold text-xs px-3.5 py-1.5 rounded-full shadow active:scale-95 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> {t('profile.whatsappCta')}
                      </a>
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold mb-3 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" style={{ color: brandColor }} /> {t('profile.howItWorks')}
                  </h3>
                  <ul className="space-y-3">
                    {[
                      { icon: Star, text: t('profile.how1') },
                      { icon: Gift, text: t('profile.how2') },
                      { icon: Crown, text: t('profile.how3') },
                    ].map((s, i) => (
                      <li key={i} className="flex gap-3 items-start">
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${brandColor}15`, color: brandColor }}
                        >
                          <s.icon className="w-4 h-4" />
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground pt-1.5">{s.text}</p>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold mb-2">{t('profile.faq')}</h3>
                  <details className="group border-b border-border last:border-0 py-2">
                    <summary className="flex items-center justify-between cursor-pointer text-sm font-bold list-none">
                      {t('profile.faq1Q')}
                      <ChevronRight className="w-4 h-4 group-open:rotate-90 transition" />
                    </summary>
                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                      {t('profile.faq1A')}
                    </p>
                  </details>
                  <details className="group border-b border-border last:border-0 py-2">
                    <summary className="flex items-center justify-between cursor-pointer text-sm font-bold list-none">
                      {t('profile.faq2Q')}
                      <ChevronRight className="w-4 h-4 group-open:rotate-90 transition" />
                    </summary>
                    <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                      {t('profile.faq2A')}
                    </p>
                  </details>
                </section>

                <p className="text-[10px] text-center text-muted-foreground py-2">
                  {t('profile.loggedInAs')} <strong>{masked}</strong>
                </p>
              </>
            ) : (
              <>
                <div className="rounded-2xl border-2 border-dashed border-primary/30 bg-card p-6 text-center shadow-sm">
                  <div
                    className="w-16 h-16 rounded-2xl mx-auto mb-3 flex items-center justify-center shadow-md"
                    style={{ background: 'linear-gradient(135deg, #fcd34d, #b45309)' }}
                  >
                    <Crown className="w-8 h-8 text-white fill-white" />
                  </div>
                  <h3 className="text-lg font-extrabold mb-1">{t('profile.guestTitle')}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t('profile.guestDesc')}
                  </p>
                </div>

                <div
                  className="rounded-2xl p-4 text-white shadow-lg relative overflow-hidden"
                  style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}
                >
                  <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10" />
                  <div className="flex items-start gap-3 relative">
                    <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="text-[10px] uppercase tracking-wider font-bold opacity-90 mb-0.5">{t('profile.vipPerk')}</div>
                      <h4 className="text-sm font-extrabold mb-1">{t('profile.guestWA')}</h4>
                      <p className="text-xs leading-relaxed opacity-95">
                        {t('profile.guestWADesc')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-card border border-border p-4 shadow-sm">
                  <h3 className="text-sm font-extrabold mb-3">{t('profile.acctBenefitsTitle')}</h3>
                  <ul className="space-y-2.5">
                    {[
                      { icon: '🪙', tt: t('profile.b1t'), d: t('profile.b1d') },
                      { icon: '💰', tt: t('profile.b2t'), d: t('profile.b2d') },
                      { icon: '👑', tt: t('profile.b3t'), d: t('profile.b3d') },
                      { icon: '🏆', tt: t('profile.b4t'), d: t('profile.b4d') },
                    ].map((b) => (
                      <li key={b.tt} className="flex gap-3 items-center p-2 rounded-lg bg-muted/40">
                        <span className="text-2xl">{b.icon}</span>
                        <div>
                          <div className="text-sm font-bold">{b.tt}</div>
                          <div className="text-[11px] text-muted-foreground">{b.d}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  className="w-full font-extrabold h-12 rounded-2xl shadow-lg"
                  style={{ backgroundColor: brandColor }}
                  onClick={() => { setOpen(false); toast({ title: t('profile.addToCartTitle'), description: t('profile.addToCartDesc') }); }}
                >
                  {t('profile.gotIt')}
                </Button>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
};
