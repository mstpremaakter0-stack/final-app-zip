import { ReactNode, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Lock, Crown, Sparkles } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantTier, TierFeature } from '@/hooks/useRestaurantTier';
import { UpgradePrompt } from './UpgradePrompt';

interface Props {
  feature: TierFeature;
  children: ReactNode;
  /** When true, renders a locked-state card overlay instead of children */
  blockEntirePage?: boolean;
  /** Optional friendly title for the locked card */
  title?: string;
}

/**
 * Wraps content with a tier-feature gate.
 * - If tier allows: renders children
 * - If blocked + blockEntirePage: shows upgrade card
 * - If blocked + !blockEntirePage: renders children but intercepts clicks to show upgrade modal
 */
export const FeatureGate = ({ feature, children, blockEntirePage, title }: Props) => {
  const { data: restaurant } = useOwnerRestaurant();
  const { tier, hasFeature, isLoading } = useRestaurantTier(restaurant?.id);
  const [promptOpen, setPromptOpen] = useState(false);

  if (isLoading || !restaurant) return <>{children}</>;
  if (hasFeature(feature)) return <>{children}</>;

  if (blockEntirePage) {
    return (
      <div className="p-4 md:p-6 max-w-2xl">
        <Card className="p-8 text-center bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/15 mb-4">
            <Lock className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-2xl font-extrabold mb-2">{title || 'Locked Feature'}</h2>
          <p className="text-muted-foreground mb-6 text-sm">
            Apnar current plan: <span className="font-bold capitalize">{tier}</span>.
            Ei feature unlock korte upgrade dorkar.
          </p>
          <Button onClick={() => setPromptOpen(true)} className="rounded-xl">
            <Sparkles className="w-4 h-4 mr-2" />
            View Upgrade Options
          </Button>
        </Card>
        <UpgradePrompt open={promptOpen} onClose={() => setPromptOpen(false)} feature={feature} currentTier={tier} />
      </div>
    );
  }

  // Inline mode — wrap children in clickable overlay
  return (
    <>
      <div className="relative" onClickCapture={(e) => { e.preventDefault(); e.stopPropagation(); setPromptOpen(true); }}>
        <div className="opacity-50 pointer-events-none select-none">{children}</div>
        <div className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-sm rounded-xl cursor-pointer">
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-lg">
            <Crown className="w-3.5 h-3.5" /> Upgrade Required
          </span>
        </div>
      </div>
      <UpgradePrompt open={promptOpen} onClose={() => setPromptOpen(false)} feature={feature} currentTier={tier} />
    </>
  );
};
