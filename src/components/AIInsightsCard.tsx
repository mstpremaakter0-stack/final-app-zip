import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sparkles, Package, Users, UtensilsCrossed, TrendingUp, AlertTriangle, Loader2, RefreshCw, Crown } from 'lucide-react';
import { useGenerateAIInsights, type AIInsightsResponse } from '@/hooks/useAIInsights';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { UpgradePrompt } from '@/components/UpgradePrompt';

const ICON_MAP = {
  stock: Package, staff: Users, menu: UtensilsCrossed, trend: TrendingUp, warning: AlertTriangle,
};
const ICON_COLOR = {
  stock: 'text-blue-600 bg-blue-50',
  staff: 'text-purple-600 bg-purple-50',
  menu: 'text-primary bg-primary/10',
  trend: 'text-green-600 bg-green-50',
  warning: 'text-orange-600 bg-orange-50',
};

interface Props { restaurantId: string }

export const AIInsightsCard = ({ restaurantId }: Props) => {
  const { hasFeature, tier } = useRestaurantTier(restaurantId);
  const allowed = hasFeature('ai_stock_predictor');
  const [data, setData] = useState<AIInsightsResponse | null>(null);
  const [days, setDays] = useState<7 | 30>(30);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const mutation = useGenerateAIInsights();

  const generate = async (d: 7 | 30) => {
    setDays(d);
    const res = await mutation.mutateAsync({ restaurantId, days: d });
    setData(res);
  };

  if (!allowed) {
    return (
      <>
        <Card className="p-5 mb-6 border-2 border-dashed border-primary/30 bg-gradient-to-br from-primary/5 to-transparent">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-bold">🤖 AI Stock Predictor</h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 inline-flex items-center gap-1">
                  <Crown className="w-3 h-3" /> Platinum
                </span>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                AI দিয়ে আগামী সপ্তাহের কাঁচামাল চাহিদা, peak hours এর জন্য staff planning, আর menu insight পান।
              </p>
              <Button size="sm" onClick={() => setShowUpgrade(true)}>
                <Crown className="w-4 h-4 mr-1" /> Platinum এ Upgrade করুন
              </Button>
            </div>
          </div>
        </Card>
        {showUpgrade && <UpgradePrompt open={showUpgrade} feature="ai_stock_predictor" currentTier={tier} onClose={() => setShowUpgrade(false)} />}
      </>
    );
  }

  return (
    <Card className="p-5 mb-6">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" /> 🤖 AI Stock Predictor
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => generate(7)}
            disabled={mutation.isPending}
            className={`text-xs px-2 py-1 rounded-md font-medium ${days === 7 && data ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}
          >৭ দিন</button>
          <button
            onClick={() => generate(30)}
            disabled={mutation.isPending}
            className={`text-xs px-2 py-1 rounded-md font-medium ${days === 30 && data ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}
          >৩০ দিন</button>
        </div>
      </div>

      {!data && !mutation.isPending && (
        <div className="text-center py-6">
          <p className="text-sm text-muted-foreground mb-3">
            গত sales, expense আর peak hours দেখে AI বলবে সামনে কী লাগতে পারে।
          </p>
          <Button onClick={() => generate(30)} disabled={mutation.isPending}>
            <Sparkles className="w-4 h-4 mr-1" /> Insight তৈরি করুন
          </Button>
        </div>
      )}

      {mutation.isPending && (
        <div className="text-center py-8">
          <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
          <p className="text-sm text-muted-foreground">AI ভাবছে... একটু অপেক্ষা করুন</p>
        </div>
      )}

      {data && !mutation.isPending && (
        <div>
          <div className="p-3 mb-3 rounded-lg bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20">
            <p className="text-sm font-semibold">💡 {data.summary}</p>
          </div>

          <div className="space-y-2">
            {data.insights.map((ins, i) => {
              const Icon = ICON_MAP[ins.icon] || Package;
              return (
                <div key={i} className="flex gap-3 p-3 rounded-lg border border-border bg-card">
                  <div className={`p-2 rounded-lg shrink-0 h-fit ${ICON_COLOR[ins.icon] || 'text-muted-foreground bg-muted'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm mb-0.5">{ins.title}</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{ins.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
            <p className="text-[10px] text-muted-foreground">
              {data.data_points.items} items · {data.data_points.expenses} expenses · {data.data_points.days} দিন
            </p>
            <button
              onClick={() => generate(days)}
              className="text-xs text-primary font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <RefreshCw className="w-3 h-3" /> আবার generate করুন
            </button>
          </div>
        </div>
      )}
    </Card>
  );
};
