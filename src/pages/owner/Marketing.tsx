import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Zap, Coins, Crown, UserX, MessageCircle, MessageSquare, Cake, Gift, Package, Flame, Music2, ClipboardList, Megaphone, Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { PageGuide } from '@/components/PageGuide';
import { GUIDES } from '@/lib/pageGuides';
import { FeatureGate } from '@/components/FeatureGate';
import { HubHeader } from '@/components/owner/HubHeader';
import type { TierFeature } from '@/hooks/useRestaurantTier';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import OnlinePromoToggleCard from '@/components/owner/OnlinePromoToggleCard';

const Gated = ({ feature, title, children }: { feature: TierFeature; title: string; children: React.ReactNode }) => (
  <FeatureGate feature={feature} blockEntirePage title={title}>{children}</FeatureGate>
);

const Spins = lazyWithRetry(() => import('./Spins').then(m => ({ default: m.OwnerSpinsInner })));
const UpsellRules = lazyWithRetry(() => import('./UpsellRules').then(m => ({ default: m.UpsellRulesInner })));
const LoyaltyOffers = lazyWithRetry(() => import('./LoyaltyOffers'));
const Memberships = lazyWithRetry(() => import('./Memberships'));
const Churn = lazyWithRetry(() => import('./Churn'));
const WhatsApp = lazyWithRetry(() => import('./WhatsAppMarketing'));
const Reviews = lazyWithRetry(() => import('./Reviews').then(m => ({ default: m.OwnerReviewsInner })));
const BirthdayClub = lazyWithRetry(() => import('./BirthdayClub'));
const BogoRules = lazyWithRetry(() => import('./BogoRules'));
const Combos = lazyWithRetry(() => import('./Combos'));
const FlashSales = lazyWithRetry(() => import('./FlashSales'));
const WelcomeVip = lazyWithRetry(() => import('./WelcomeVip'));
const MusicVibe = lazyWithRetry(() => import('./MusicVibe'));
const SurveySettings = lazyWithRetry(() => import('./SurveySettings'));

type TabKey =
  | 'spins' | 'bogo' | 'combos' | 'flash'
  | 'loyalty' | 'memberships' | 'welcome' | 'birthday'
  | 'whatsapp' | 'reviews' | 'survey' | 'music'
  | 'winback' | 'upsell';

type GroupDef = {
  key: string;
  label: string;
  icon: any;
  hint: string;
  tabs: { key: TabKey; label: string; icon: any; desc: string }[];
};

const Marketing = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const active = (params.get('tab') as TabKey) || 'spins';

  const GROUPS: GroupDef[] = [
    {
      key: 'promo', label: t('ownerMarketing.groupPromo'), icon: Megaphone, hint: t('ownerMarketing.groupPromoHint'),
      tabs: [
        { key: 'spins', label: t('ownerMarketing.tabSpins'), icon: Sparkles, desc: t('ownerMarketing.tabSpinsDesc') },
        { key: 'bogo', label: t('ownerMarketing.tabBogo'), icon: Gift, desc: t('ownerMarketing.tabBogoDesc') },
        { key: 'combos', label: t('ownerMarketing.tabCombos'), icon: Package, desc: t('ownerMarketing.tabCombosDesc') },
        { key: 'flash', label: t('ownerMarketing.tabFlash'), icon: Flame, desc: t('ownerMarketing.tabFlashDesc') },
      ],
    },
    {
      key: 'loyal', label: t('ownerMarketing.groupLoyal'), icon: Coins, hint: t('ownerMarketing.groupLoyalHint'),
      tabs: [
        { key: 'loyalty', label: t('ownerMarketing.tabLoyalty'), icon: Coins, desc: t('ownerMarketing.tabLoyaltyDesc') },
        { key: 'memberships', label: t('ownerMarketing.tabMemberships'), icon: Crown, desc: t('ownerMarketing.tabMembershipsDesc') },
        { key: 'welcome', label: t('ownerMarketing.tabWelcome'), icon: Crown, desc: t('ownerMarketing.tabWelcomeDesc') },
        { key: 'birthday', label: t('ownerMarketing.tabBirthday'), icon: Cake, desc: t('ownerMarketing.tabBirthdayDesc') },
      ],
    },
    {
      key: 'engage', label: t('ownerMarketing.groupEngage'), icon: MessageCircle, hint: t('ownerMarketing.groupEngageHint'),
      tabs: [
        { key: 'whatsapp', label: t('ownerMarketing.tabWhatsapp'), icon: MessageCircle, desc: t('ownerMarketing.tabWhatsappDesc') },
        { key: 'reviews', label: t('ownerMarketing.tabReviews'), icon: MessageSquare, desc: t('ownerMarketing.tabReviewsDesc') },
        { key: 'survey', label: t('ownerMarketing.tabSurvey'), icon: ClipboardList, desc: t('ownerMarketing.tabSurveyDesc') },
        { key: 'music', label: t('ownerMarketing.tabMusic'), icon: Music2, desc: t('ownerMarketing.tabMusicDesc') },
      ],
    },
    {
      key: 'retain', label: t('ownerMarketing.groupRetain'), icon: Heart, hint: t('ownerMarketing.groupRetainHint'),
      tabs: [
        { key: 'winback', label: t('ownerMarketing.tabWinback'), icon: UserX, desc: t('ownerMarketing.tabWinbackDesc') },
        { key: 'upsell', label: t('ownerMarketing.tabUpsell'), icon: Zap, desc: t('ownerMarketing.tabUpsellDesc') },
      ],
    },
  ];

  const findGroup = (tab: TabKey) => GROUPS.find((g) => g.tabs.some((tt) => tt.key === tab))!.key;
  const findTab = (tab: TabKey) => {
    for (const g of GROUPS) {
      const tt = g.tabs.find((x) => x.key === tab);
      if (tt) return { group: g, tab: tt };
    }
    return null;
  };

  const [openGroup, setOpenGroup] = useState<string>(() => findGroup(active));
  const setTab = (k: TabKey) => {
    setParams({ tab: k }, { replace: true });
    setOpenGroup(findGroup(k));
  };

  const current = findTab(active);
  const groupTabs = GROUPS.find((g) => g.key === openGroup)?.tabs ?? [];
  const isCardOpen = !!current && current.tab.key === active;

  const renderContent = () => (
    <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>}>
      {active === 'spins' && <Gated feature="spin" title="🎡 Spin Wheel"><Spins /></Gated>}
      {active === 'upsell' && <Gated feature="upsell" title="⚡ Smart Upsell"><UpsellRules /></Gated>}
      {active === 'bogo' && <Gated feature="upsell" title="🎁 BOGO Rules"><BogoRules /></Gated>}
      {active === 'combos' && <Gated feature="upsell" title="📦 Combo Deals"><Combos /></Gated>}
      {active === 'flash' && <Gated feature="upsell" title="🔥 Flash Sales"><FlashSales /></Gated>}
      {active === 'welcome' && <Gated feature="welcome_vip" title="👑 Welcome / VIP"><WelcomeVip /></Gated>}
      {active === 'loyalty' && <Gated feature="loyalty_offers_feature" title="💰 Loyalty Offers"><LoyaltyOffers /></Gated>}
      {active === 'memberships' && <Gated feature="memberships" title="👑 Membership Cards"><Memberships /></Gated>}
      {active === 'birthday' && <Gated feature="birthday_club" title="🎂 Birthday Club"><BirthdayClub /></Gated>}
      {active === 'winback' && <Gated feature="churn_winback" title="🎯 Win-Back Campaigns"><Churn /></Gated>}
      {active === 'whatsapp' && <Gated feature="whatsapp_marketing" title="💬 WhatsApp Marketing"><WhatsApp /></Gated>}
      {active === 'reviews' && <Gated feature="reviews" title="⭐ Customer Reviews"><Reviews /></Gated>}
      {active === 'survey' && <Gated feature="reviews" title="📋 Survey & Gift"><SurveySettings /></Gated>}
      {active === 'music' && <Gated feature="music_vibe" title="🎵 Music Vibe"><MusicVibe /></Gated>}
    </Suspense>
  );

  const { data: restaurant } = useOwnerRestaurant();
  const { tier, billingMode } = useRestaurantTier(restaurant?.id);
  const activeColumn = billingMode === 'credit' ? 'credit' : tier;

  return (
    <div>
      <HubHeader
        title={t('ownerMarketing.title')}
        description={t('ownerMarketing.subtitle')}
      />

      <div className="px-4 md:px-6 pt-3 pb-8 max-w-7xl mx-auto">
        {/* Tier debug chip — admin-ke bole dey kon column toggle korte hobe */}
        <div className="mb-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted/60 border border-border text-[11px]">
          <span className="text-muted-foreground">Tier:</span>
          <span className="font-bold capitalize">{tier}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">Mode:</span>
          <span className="font-bold capitalize">{billingMode}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground">Active column:</span>
          <span className="font-bold uppercase text-primary">{activeColumn}</span>
        </div>

        {/* Group Tabs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-muted/50 border border-border">
          {GROUPS.map((g) => {
            const isActive = openGroup === g.key;
            const GIcon = g.icon;
            return (
              <button
                key={g.key}
                onClick={() => { setOpenGroup(g.key); setTab(g.tabs[0].key); }}
                className={cn(
                  'rounded-xl px-3 py-2.5 transition-all flex items-center justify-center gap-2 text-sm font-semibold',
                  isActive
                    ? 'bg-card text-primary shadow-sm border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <GIcon className="w-4 h-4 shrink-0" />
                <span>{g.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab cards grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 mt-4">
          {groupTabs.map((tt) => {
            const isActive = active === tt.key;
            const Icon = tt.icon;
            return (
              <button
                key={tt.key}
                onClick={() => setTab(tt.key)}
                className={cn(
                  'group text-left rounded-xl p-2.5 border transition-all duration-200 bg-card relative overflow-hidden',
                  isActive
                    ? 'border-primary shadow-sm ring-1 ring-primary/20'
                    : 'border-border hover:border-primary/40'
                )}
              >
                <div className="flex items-center gap-2">
                  <div className={cn(
                    'size-8 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                    isActive ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary group-hover:bg-primary/15'
                  )}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[13px] text-foreground leading-tight truncate" style={{ fontFamily: 'serif' }}>
                      {tt.label}
                    </h3>
                    <p className="text-[10px] text-muted-foreground leading-tight truncate">{tt.desc}</p>
                  </div>
                </div>
                {isActive && (
                  <div className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary animate-pulse" />
                )}
              </button>
            );
          })}
        </div>

        {/* Content panel */}
        {openGroup === 'promo' && <div className="mt-4"><OnlinePromoToggleCard /></div>}

        {/* Content panel */}
        {isCardOpen && (
          <div className="mt-6 rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
            <div className="flex items-center gap-3 border-b border-border bg-muted/30 px-5 py-3">
              <div className="size-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                <current.tab.icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{current.group.label}</p>
                <h2 className="text-sm md:text-base font-bold leading-tight" style={{ fontFamily: 'serif' }}>{current.tab.label}</h2>
              </div>
            </div>
            <div>{renderContent()}</div>
          </div>
        )}
      </div>

      {GUIDES[`marketing:${active}`] && (
        <PageGuide
          title={GUIDES[`marketing:${active}`].title}
          steps={GUIDES[`marketing:${active}`].steps}
          outcomes={GUIDES[`marketing:${active}`].outcomes}
        />
      )}
    </div>
  );
};

export default Marketing;
