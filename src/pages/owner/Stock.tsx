import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, Receipt } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { PageGuide } from '@/components/PageGuide';
import { GUIDES } from '@/lib/pageGuides';
import { FeatureGate } from '@/components/FeatureGate';

const Inventory = lazyWithRetry(() => import('./Inventory'));
const Expenses = lazyWithRetry(() => import('./Expenses'));

const TAB_KEYS = ['inventory', 'expenses'] as const;
type TabKey = typeof TAB_KEYS[number];

const Stock = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const active = (params.get('tab') as TabKey) || 'inventory';
  const setTab = (k: TabKey) => setParams({ tab: k }, { replace: true });

  const TABS: { key: TabKey; label: string; icon: typeof Package }[] = [
    { key: 'inventory', label: t('ownerStock.tabInventory'), icon: Package },
    { key: 'expenses', label: t('ownerStock.tabExpenses'), icon: Receipt },
  ];

  return (
    <div>
      <div className="border-b border-border bg-card">
        <div className="px-4 md:px-6 pt-4">
          <h1 className="text-2xl font-extrabold">{t('ownerStock.title')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('ownerStock.subtitle')}</p>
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
        {active === 'inventory' && <FeatureGate feature="inventory_management" blockEntirePage title={t('ownerStock.gateInventoryTitle')}><Inventory /></FeatureGate>}
        {active === 'expenses' && <FeatureGate feature="expense_tracker" blockEntirePage title={t('ownerStock.gateExpenseTitle')}><Expenses /></FeatureGate>}
      </Suspense>

      {GUIDES[`stock:${active}`] && (
        <PageGuide
          title={GUIDES[`stock:${active}`].title}
          steps={GUIDES[`stock:${active}`].steps}
          outcomes={GUIDES[`stock:${active}`].outcomes}
        />
      )}
    </div>
  );
};

export default Stock;
