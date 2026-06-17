import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Sparkles, Crown, Lock } from 'lucide-react';
import { Tier, TierFeature, TIER_LABEL, TIER_COLOR } from '@/hooks/useRestaurantTier';

const FEATURE_INFO: Record<TierFeature, { label: string; needs: Tier; icon: string }> = {
  spin: { label: 'Spin Wheel & Prizes', needs: 'pro', icon: '🎡' },
  upsell: { label: 'Smart Upselling', needs: 'pro', icon: '🛒' },
  reviews: { label: 'Customer Reviews', needs: 'pro', icon: '⭐' },
  unlimited_menu: { label: 'Unlimited Menu Items', needs: 'pro', icon: '🍽️' },
  custom_domain: { label: 'Custom Domain', needs: 'platinum', icon: '🌐' },
  analytics: { label: 'Advanced Analytics', needs: 'platinum', icon: '📊' },
  lower_fee: { label: 'Lower Platform Fee (3%)', needs: 'platinum', icon: '💰' },
  ai_suggestions: { label: 'AI Suggestions', needs: 'platinum', icon: '🤖' },
  waiter_calls: { label: 'Waiter Calls', needs: 'free', icon: '🔔' },
  customer_history: { label: 'Customer History', needs: 'pro', icon: '👥' },
  gift_cards: { label: 'Gift Cards', needs: 'platinum', icon: '🎁' },
  winners_ticker: { label: 'Winners Ticker', needs: 'pro', icon: '🏆' },
  analytics_dashboard: { label: 'Customer Analytics Dashboard', needs: 'pro', icon: '📈' },
  expense_tracker: { label: 'Expense Tracker', needs: 'pro', icon: '🧾' },
  ai_stock_predictor: { label: 'AI Stock Predictor', needs: 'platinum', icon: '🤖' },
  staff_management: { label: 'Staff Attendance & Performance', needs: 'platinum', icon: '👥' },
  inventory_management: { label: 'Inventory & Recipe Costing', needs: 'pro', icon: '📦' },
  preorders: { label: 'Pre-Orders / Takeaway', needs: 'pro', icon: '🥡' },
  reservations: { label: 'Table Reservations', needs: 'free', icon: '📅' },
  loyalty_program: { label: 'Loyalty Program (Points)', needs: 'pro', icon: '⭐' },
  loyalty_offers_feature: { label: 'Loyalty Offers / Discounts', needs: 'pro', icon: '🏷️' },
  memberships: { label: 'Membership Cards & Tiers', needs: 'platinum', icon: '👑' },
  happy_hour: { label: 'Happy Hour Discounts', needs: 'pro', icon: '⏰' },
  weather_suggestions: { label: 'Weather-based Suggestions', needs: 'pro', icon: '🌦️' },
  tips_collection: { label: 'Staff Tips Collection', needs: 'pro', icon: '💵' },
  pos: { label: 'POS / Manual Sales', needs: 'free', icon: '🧾' },
  whatsapp_marketing: { label: 'WhatsApp Marketing', needs: 'platinum', icon: '💬' },
  churn_winback: { label: 'Churn Prediction & Win-Back', needs: 'platinum', icon: '🔄' },
  hot_zone_map: { label: 'Customer Hot-Zone Map', needs: 'platinum', icon: '📍' },
  multi_outlet: { label: 'Multi-Outlet Analytics', needs: 'platinum', icon: '🏢' },
  personalized_offers: { label: 'AI Personalized Offers', needs: 'platinum', icon: '🎯' },
  voice_alerts: { label: 'Voice Alerts (Bangla TTS)', needs: 'free', icon: '🔊' },
  offline_pos: { label: 'Offline POS Sync', needs: 'pro', icon: '📡' },
  birthday_club: { label: 'Birthday & Anniversary Club', needs: 'free', icon: '🎂' },
  welcome_vip: { label: 'Welcome / VIP Greetings', needs: 'pro', icon: '👑' },
  music_vibe: { label: 'Music Vibe Voting', needs: 'pro', icon: '🎵' },
  online_order: { label: 'Online Delivery', needs: 'free', icon: '🛵' },
  entry_dashboard: { label: 'Entry Dashboard', needs: 'free', icon: '🚪' },
};

interface Props {
  open: boolean;
  onClose: () => void;
  feature: TierFeature;
  currentTier: Tier;
}

export const UpgradePrompt = ({ open, onClose, feature, currentTier }: Props) => {
  const info = FEATURE_INFO[feature];
  const needsPlatinum = info.needs === 'platinum';
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            Upgrade Required
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="flex items-center gap-3 p-4 bg-muted rounded-xl">
            <span className="text-3xl">{info.icon}</span>
            <div>
              <p className="font-bold">{info.label}</p>
              <p className="text-xs text-muted-foreground">
                Apnar current plan: <span className="font-bold capitalize">{currentTier}</span>
              </p>
            </div>
          </div>
          <div className="bg-gradient-to-br from-primary/10 to-primary/5 p-4 rounded-xl border border-primary/20">
            <div className="flex items-center gap-2 mb-2">
              {needsPlatinum ? <Crown className="w-5 h-5 text-primary" /> : <Sparkles className="w-5 h-5 text-primary" />}
              <p className="font-extrabold">
                Upgrade to {needsPlatinum ? 'Platinum 💎' : 'Pro ⭐'}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              Ei feature unlock korte {needsPlatinum ? 'Platinum' : 'Pro'} plan dorkar. Admin er sathe contact korun upgrade korar jonno.
            </p>
          </div>
          <Button onClick={onClose} variant="outline" className="w-full">Ekhon na</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

interface BadgeProps { tier: Tier }
export const TierBadge = ({ tier }: BadgeProps) => {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${TIER_COLOR[tier]}`}>
      {TIER_LABEL[tier]}
    </span>
  );
};
