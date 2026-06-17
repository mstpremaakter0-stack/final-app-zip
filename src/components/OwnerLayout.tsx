import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { LayoutDashboard, UtensilsCrossed, QrCode, ListOrdered, ChefHat, LogOut, ShieldCheck, Palette, Volume2, VolumeX, Wallet, Sparkles, MessageSquare, Zap, ArrowLeft, BarChart3, Receipt, Users, Calendar, Package, Soup, Coins, Crown, UserX, MessageCircle, CalendarClock, Heart, Building2, MapPinned, ChevronDown, ChevronUp, Banknote, CalendarDays, History as HistoryIcon, ClipboardCheck, Bike } from 'lucide-react';
import { unlockVoice } from '@/lib/banglaVoice';
import { OutletSwitcher } from './OutletSwitcher';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/hooks/useAuth';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useIsSuperAdmin } from '@/hooks/useIsSuperAdmin';
import { useVoiceMute, useVoiceVolume } from '@/hooks/useVoiceMute';
import { useRestaurantTier, TIER_LABEL, TIER_COLOR } from '@/hooks/useRestaurantTier';
import { cn } from '@/lib/utils';
import { GlobalAlerts } from './GlobalAlerts';
import { LanguageToggle } from './LanguageToggle';
import { CreditExhaustedOverlay } from './CreditExhaustedOverlay';
import { SupportWidget } from './owner/SupportWidget';
import { OnlineOrderNotifier } from './owner/OnlineOrderNotifier';

export const OwnerLayout = () => {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: isSuperAdmin } = useIsSuperAdmin();
  const { muted, toggle } = useVoiceMute();
  const { level: volLevel, setLevel: setVolLevel } = useVoiceVolume();
  const cycleVol = () => setVolLevel(volLevel === 'low' ? 'medium' : volLevel === 'medium' ? 'high' : 'low');
  const volLabel = volLevel === 'low' ? 'কম' : volLevel === 'medium' ? 'মাঝারি' : 'জোরে';
  const { tier, billingMode, hasFeature } = useRestaurantTier(restaurant?.id);
  const navigate = useNavigate();

  const [showMore, setShowMore] = useState(true);
  const [soundUnlocked, setSoundUnlocked] = useState(false);
  const [soundDismissed, setSoundDismissed] = useState(() => {
    try { return sessionStorage.getItem('flavor_sound_dismissed') === '1'; } catch { return false; }
  });
  const dismissSound = () => {
    try { sessionStorage.setItem('flavor_sound_dismissed', '1'); } catch { /* ignore */ }
    setSoundDismissed(true);
  };
  const ROOT_PATHS = new Set(['/owner/dashboard', '/owner/orders', '/owner/kitchen', '/owner/pos']);
  const isRootPath = ROOT_PATHS.has(window.location.pathname);

  // Auto-unlock voice on ANY user interaction so alerts work from every owner page.
  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const ok = await unlockVoice();
      if (mounted) setSoundUnlocked(ok);
    };
    refresh();

    const onInteract = async () => {
      const ok = await unlockVoice();
      if (!mounted) return;
      setSoundUnlocked(ok);
      if (!ok) return;
      window.removeEventListener('click', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    window.addEventListener('click', onInteract);
    window.addEventListener('touchstart', onInteract);
    window.addEventListener('keydown', onInteract);
    window.addEventListener('pointerdown', onInteract);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mounted = false;
      window.removeEventListener('click', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Daily-use items (always visible at top)
  const primaryItems = [
    { to: '/owner/dashboard', icon: LayoutDashboard, label: t('nav.dashboard') },
    { to: '/owner/orders', icon: ListOrdered, label: t('nav.orders') },
    { to: '/owner/kitchen', icon: ChefHat, label: t('nav.kitchen') },
    { to: '/owner/table-history', icon: HistoryIcon, label: '📜 ' + t('nav.tableHistory') },
    { to: '/owner/pos', icon: Receipt, label: t('nav.pos') },
    ...(hasFeature('online_order') ? [{ to: '/owner/online', icon: Bike, label: '🛵 ' + t('nav.onlineDelivery') }] : []),
  ];

  // Hub pages (grouped — see less default)
  const hubItems = [
    { to: '/owner/menu-hub', icon: UtensilsCrossed, label: '🍽️ ' + t('nav.menuTables') },
    ...(hasFeature('rider_wallet_mgmt', true) ? [{ to: '/owner/rider-charge', icon: Bike, label: '💸 Rider Wallet' }] : []),
    { to: '/owner/bookings', icon: CalendarClock, label: '📅 ' + t('nav.bookings') },
    { to: '/owner/stock', icon: Package, label: '📦 ' + t('nav.stockCost') },
    { to: '/owner/finance', icon: Banknote, label: '💰 ' + t('nav.finance') },
    { to: '/owner/marketing', icon: Sparkles, label: '🎁 ' + t('nav.marketing') },
    { to: '/owner/insights', icon: BarChart3, label: '📊 ' + t('nav.insights') },
    { to: '/owner/staff', icon: Users, label: '👥 ' + t('nav.staff') },
    { to: '/owner/branding', icon: Palette, label: '🎨 ' + t('nav.branding') },
  ];

  const moreGroups: { label: string; items: { to: string; icon: any; label: string }[] }[] = [
    { label: t('nav.groupHubs'), items: hubItems },
    {
      label: t('nav.groupTools'),
      items: [
        { to: '/owner/qr-test', icon: QrCode, label: '🧪 ' + t('nav.qrTest') },
        ...(import.meta.env.PROD ? [] : [{ to: '/owner/test-checklist', icon: ClipboardCheck, label: '✅ ' + t('nav.testChecklist') }]),
      ],
    },
  ];

  {
    const settingsItems: { to: string; icon: any; label: string }[] = [
      ...(billingMode === 'credit' ? [{ to: '/owner/credits', icon: Coins, label: t('nav.credits') }] : []),
    ];
    moreGroups.push({ label: t('nav.groupSettings'), items: settingsItems });
  }

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <GlobalAlerts />
      <CreditExhaustedOverlay />
      <SupportWidget />
      {/* Sidebar (desktop) / Top bar (mobile) */}
      <aside className="md:w-60 md:min-h-screen border-b md:border-b-0 md:border-r border-border bg-card md:flex md:flex-col">
        <div className="p-4 border-b border-border flex items-center justify-between md:block">
          <div>
            <h1 className="text-xl font-extrabold">
              Flavor<span className="text-primary">!</span>
            </h1>
            {restaurant && (
              <div className="mt-1.5 space-y-1.5">
                <OutletSwitcher />
                <div className="flex flex-wrap items-center gap-1">
                  <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold", TIER_COLOR[tier])}>
                    {TIER_LABEL[tier]} {t('nav.planSuffix')}
                  </span>
                  <span className={cn(
                    "inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold",
                    billingMode === 'subscription' ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"
                  )}>
                    {billingMode === 'subscription' ? t('nav.billingSubscription') : t('nav.billingCredit')}
                  </span>
                </div>
              </div>
            )}
          </div>
          {/* Mobile-only controls */}
          <div className="md:hidden flex items-center gap-2">
            <LanguageToggle />
            <button
              onClick={toggle}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border hover:bg-secondary"
              title={muted ? t('nav.voiceOn') : t('nav.voiceOff')}
            >
              {muted ? <VolumeX className="w-4 h-4 text-destructive" /> : <Volume2 className="w-4 h-4 text-primary" />}
            </button>
          </div>
        </div>
        <nav className="flex md:flex-col overflow-x-auto md:overflow-visible p-2 gap-1">
          {primaryItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )
              }
            >
              <item.icon className="w-4 h-4" />
              <span className="hidden md:inline">{item.label}</span>
            </NavLink>
          ))}

          <button
            onClick={() => setShowMore((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            {showMore ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            {showMore ? t('common.seeLess') : t('common.seeMore')}
          </button>

          {showMore && moreGroups.map((group) => (
            <div key={group.label} className="md:mt-2 md:pt-2 md:border-t md:border-border flex md:flex-col gap-1">
              <div className="hidden md:block px-3 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/70">
                {group.label}
              </div>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors',
                      isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )
                  }
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}

          {isSuperAdmin && (
            <NavLink
              to="/admin-portal-x7k9/overview"
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors md:mt-2 md:border-t md:pt-3 md:border-border',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-primary hover:bg-secondary'
                )
              }
            >
              <ShieldCheck className="w-4 h-4" />
              {t('nav.adminPortal')}
            </NavLink>
          )}
        </nav>
        <div className="hidden md:block mt-auto p-2 border-t border-border space-y-1">
          <LanguageToggle variant="full" className="w-full justify-start" />
          <button
            onClick={toggle}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary"
            title={muted ? t('nav.voiceOn') : t('nav.voiceOff')}
          >
            {muted ? <VolumeX className="w-4 h-4 text-destructive" /> : <Volume2 className="w-4 h-4 text-primary" />}
            {muted ? t('nav.voiceOff') : t('nav.voiceOn')}
          </button>
          <button
            onClick={cycleVol}
            disabled={muted}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary disabled:opacity-40"
            title="Voice volume"
          >
            <Volume2 className="w-4 h-4 text-primary" />
            <span>ভলিউম: <strong>{volLabel}</strong></span>
          </button>
          <button onClick={handleSignOut} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary">
            <LogOut className="w-4 h-4" /> {t('nav.signOut')}
          </button>
        </div>
      </aside>

      <main className="owner-shell flex-1 overflow-x-hidden pb-16 md:pb-0">
        <div className="sticky top-0 z-10 bg-background/80 backdrop-blur border-b border-border px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            {!isRootPath ? (
              <button
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/owner/dashboard"))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <ArrowLeft className="w-4 h-4" /> {t('common.back')}
              </button>
            ) : <span />}
            {!soundUnlocked && !muted && !soundDismissed && (
              <div className="flex items-center gap-1">
                <button
                  onClick={async () => { const ok = await unlockVoice(); setSoundUnlocked(ok); }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-md"
                >
                  🔊 Sound চালু করুন
                </button>
                <button onClick={dismissSound} className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary" title="Dismiss">
                  ✕
                </button>
              </div>
            )}
          </div>
        </div>
        <Outlet />
        {restaurant?.id && <OnlineOrderNotifier restaurantId={restaurant.id} />}

        {/* Mobile bottom nav — daily-use shortcuts */}
        <nav className={cn(
          "md:hidden fixed bottom-0 left-0 right-0 z-20 border-t border-border bg-card grid",
          primaryItems.length === 6 ? "grid-cols-6" : "grid-cols-5"
        )}>
          {primaryItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center py-2 text-[10px] font-semibold gap-0.5',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="hidden">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </main>
    </div>
  );
};
