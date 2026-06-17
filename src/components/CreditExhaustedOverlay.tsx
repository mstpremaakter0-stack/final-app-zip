import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertOctagon, Wallet } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantCredits } from '@/hooks/useRestaurantCredits';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { Button } from '@/components/ui/button';

/**
 * Full-screen blur lock when restaurant credit is exhausted (credit mode only).
 * Shown over the entire owner app. Dismisses automatically when credit is loaded.
 * Phase 1b: 60s polling instead of realtime — admin approval is manual & rare.
 */
export const CreditExhaustedOverlay = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const { data: credits } = useRestaurantCredits(restaurant?.id);
  const { billingMode } = useRestaurantTier(restaurant?.id);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

  useEffect(() => {
    if (!restaurant?.id) return;
    const interval = 60_000 + Math.floor(Math.random() * 5_000);
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      qc.invalidateQueries({ queryKey: ['restaurant-credits', restaurant.id] });
    }, interval);
    return () => { clearInterval(timer); };
  }, [restaurant?.id, qc]);

  if (!restaurant || billingMode !== 'credit' || !credits) return null;

  const balance = Number(credits.balance ?? 0);
  const negLimit = Number(credits.negative_limit ?? 0);
  // Exhausted = balance has reached (or gone past) the allowed negative limit
  const exhausted = balance <= -negLimit;

  if (!exhausted) return null;
  // Don't trap user on the credits page — they need full access to submit a load request
  const onCreditsPage = location.pathname.startsWith('/owner/credits');
  if (onCreditsPage) return null;

  return (
    <div className="fixed inset-0 z-[100] backdrop-blur-md bg-background/80 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border-2 border-destructive rounded-2xl shadow-2xl p-6 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-destructive/10 flex items-center justify-center">
          <AlertOctagon className="w-9 h-9 text-destructive" />
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-destructive">🚫 ক্রেডিট শেষ!</h2>
          <p className="text-sm text-muted-foreground mt-1">
            আপনার restaurant এর credit limit শেষ হয়ে গেছে। নতুন order নেওয়া বন্ধ আছে।
          </p>
        </div>
        <div className="bg-secondary rounded-lg p-3 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Balance:</span><span className="font-bold text-destructive">৳{balance.toFixed(2)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Allowed limit:</span><span className="font-bold">−৳{negLimit.toFixed(2)}</span></div>
        </div>
        <Button
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate('/owner/credits'); }}
          className="w-full h-12 text-base font-bold bg-destructive hover:bg-destructive/90 text-destructive-foreground"
        >
          <Wallet className="w-5 h-5 mr-2" /> Credit Load করুন
        </Button>
        <p className="text-[11px] text-muted-foreground">Admin approve করার পর order নেওয়া আবার চালু হবে।</p>
      </div>
    </div>
  );
};
