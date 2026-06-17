import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3, Building2, MapPinned } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageGuide } from '@/components/PageGuide';
import { GUIDES } from '@/lib/pageGuides';
import { FeatureGate } from '@/components/FeatureGate';
import { useTranslation } from 'react-i18next';

const Analytics = lazyWithRetry(() => import('./Analytics'));
const MultiOutlet = lazyWithRetry(() => import('./MultiOutletAnalytics'));
const HotZone = lazyWithRetry(() => import('./HotZoneMap'));

type TabKey = 'analytics' | 'multi-outlet' | 'hot-zone';

const Insights = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const active = (params.get('tab') as TabKey) || 'analytics';
  const setTab = (k: TabKey) => setParams({ tab: k }, { replace: true });

  const TABS: { key: TabKey; label: string; icon: typeof BarChart3 }[] = [
    { key: 'analytics', label: t('ownerInsights.tabAnalytics'), icon: BarChart3 },
    { key: 'multi-outlet', label: t('ownerInsights.tabMulti'), icon: Building2 },
    { key: 'hot-zone', label: t('ownerInsights.tabHotZone'), icon: MapPinned },
  ];

  return (
    <div>
      <div className="border-b border-border bg-card">
        <div className="px-4 md:px-6 pt-4">
          <h1 className="text-2xl font-extrabold">{t('ownerInsights.title')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('ownerInsights.subtitle')}</p>
        </div>
        <div className="flex gap-1 px-4 md:px-6 mt-4 overflow-x-auto">
          {TABS.map((tab) => {
            const isActive = active === tab.key;
            const Icon = tab.icon;
            return (
              <button key={tab.key} onClick={() => setTab(tab.key)} className={cn('flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors', isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                <Icon className="w-4 h-4" />{tab.label}
              </button>
            );
          })}
        </div>
      </div>
      <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>}>
        {active === 'analytics' && <FeatureGate feature="analytics_dashboard" blockEntirePage title={t('ownerInsights.gateAnalytics')}><Analytics /></FeatureGate>}
        {active === 'multi-outlet' && <FeatureGate feature="multi_outlet" blockEntirePage title={t('ownerInsights.gateMulti')}><MultiOutlet /></FeatureGate>}
        {active === 'hot-zone' && <FeatureGate feature="hot_zone_map" blockEntirePage title={t('ownerInsights.gateHotZone')}><HotZone /></FeatureGate>}
      </Suspense>

      {GUIDES[`insights:${active}`] && (
        <PageGuide
          title={GUIDES[`insights:${active}`].title}
          steps={GUIDES[`insights:${active}`].steps}
          outcomes={GUIDES[`insights:${active}`].outcomes}
        />
      )}
    </div>
  );
};

export default Insights;
