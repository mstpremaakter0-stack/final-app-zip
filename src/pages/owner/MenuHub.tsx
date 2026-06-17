import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UtensilsCrossed, QrCode, Soup } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageGuide } from '@/components/PageGuide';
import { GUIDES } from '@/lib/pageGuides';
import { CustomerMenuPreview } from '@/components/owner/CustomerMenuPreview';
import { HubHeader } from '@/components/owner/HubHeader';

const MenuManager = lazyWithRetry(() => import('./MenuManager'));
const Tables = lazyWithRetry(() => import('./Tables'));
const Recipes = lazyWithRetry(() => import('./Recipes'));

const TAB_KEYS = ['menu', 'tables', 'recipes'] as const;
type TabKey = typeof TAB_KEYS[number];

const MenuHub = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const active = (params.get('tab') as TabKey) || 'menu';
  const setTab = (k: TabKey) => setParams({ tab: k }, { replace: true });

  const TABS: { key: TabKey; label: string; icon: typeof UtensilsCrossed }[] = [
    { key: 'menu', label: t('ownerHub.tabMenu'), icon: UtensilsCrossed },
    { key: 'tables', label: t('ownerHub.tabTables'), icon: QrCode },
    { key: 'recipes', label: t('ownerHub.tabRecipes'), icon: Soup },
  ];

  return (
    <div>
      <HubHeader
        title={t('ownerHub.menuTablesTitle')}
        description={t('ownerHub.menuTablesDesc')}
        right={<CustomerMenuPreview />}
      >
        <div className="flex gap-1 overflow-x-auto">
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
      </HubHeader>
      <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>}>
        {active === 'menu' && <MenuManager />}
        {active === 'tables' && <Tables />}
        {active === 'recipes' && <Recipes />}
      </Suspense>

      {GUIDES[`menu:${active}`] && (
        <PageGuide
          title={GUIDES[`menu:${active}`].title}
          steps={GUIDES[`menu:${active}`].steps}
          outcomes={GUIDES[`menu:${active}`].outcomes}
        />
      )}
    </div>
  );
};

export default MenuHub;
