import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, Heart, CalendarDays, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageGuide } from '@/components/PageGuide';
import { GUIDES } from '@/lib/pageGuides';
import { FeatureGate } from '@/components/FeatureGate';
import { useTranslation } from 'react-i18next';

const CashRegister = lazyWithRetry(() => import('./CashRegister'));
const Tips = lazyWithRetry(() => import('./Tips'));
const DailyReports = lazyWithRetry(() => import('./DailyReports'));
const OwnerSettlement = lazyWithRetry(() => import('./OwnerSettlement'));

type TabKey = 'cash' | 'tips' | 'reports' | 'settlement';

const TabFallback = () => (
  <div className="flex items-center justify-center py-20">
    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

const Finance = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const active = (params.get('tab') as TabKey) || 'cash';

  const setTab = (k: TabKey) => {
    setParams({ tab: k }, { replace: true });
  };

  const TABS: { key: TabKey; label: string; icon: typeof Banknote }[] = [
    { key: 'cash', label: t('ownerFinance.tabCash'), icon: Banknote },
    { key: 'tips', label: t('ownerFinance.tabTips'), icon: Heart },
    { key: 'reports', label: t('ownerFinance.tabReports'), icon: CalendarDays },
    { key: 'settlement', label: 'COD Settlement', icon: Wallet },
  ];

  return (
    <div>
      <div className="border-b border-border bg-card">
        <div className="px-4 md:px-6 pt-4">
          <h1 className="text-2xl font-extrabold">{t('ownerFinance.title')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t('ownerFinance.subtitle')}
          </p>
        </div>
        <div className="flex gap-1 px-4 md:px-6 mt-4 overflow-x-auto">
          {TABS.map((tab) => {
            const isActive = active === tab.key;
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setTab(tab.key)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors',
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <Suspense fallback={<TabFallback />}>
        {active === 'cash' && <FeatureGate feature="pos" blockEntirePage title={t('ownerFinance.gateCash')}><CashRegister /></FeatureGate>}
        {active === 'tips' && <FeatureGate feature="tips_collection" blockEntirePage title={t('ownerFinance.gateTips')}><Tips /></FeatureGate>}
        {active === 'reports' && <FeatureGate feature="analytics_dashboard" blockEntirePage title={t('ownerFinance.gateReports')}><DailyReports /></FeatureGate>}
        {active === 'settlement' && <OwnerSettlement />}
      </Suspense>

      {GUIDES[`finance:${active}`] && (
        <PageGuide
          title={GUIDES[`finance:${active}`].title}
          steps={GUIDES[`finance:${active}`].steps}
          outcomes={GUIDES[`finance:${active}`].outcomes}
        />
      )}
    </div>
  );
};

export default Finance;
