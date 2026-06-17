import { useState, useEffect } from 'react';
import { Sparkles, MessageCircle, Loader2, UserX, Phone, Calendar, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useChurnPrediction, ChurnCustomer } from '@/hooks/useChurnPrediction';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

const Churn = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const churn = useChurnPrediction();
  const [days, setDays] = useState(15);
  const [editedMessages, setEditedMessages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (restaurant?.id && !churn.data && !churn.isPending) {
      churn.mutate({ restaurantId: restaurant.id, inactiveDays: days });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id]);

  const handleRun = () => {
    if (!restaurant?.id) return;
    setEditedMessages({});
    churn.mutate({ restaurantId: restaurant.id, inactiveDays: days });
  };

  const sendWhatsApp = (c: ChurnCustomer) => {
    const text = editedMessages[c.phone] ?? c.ai_message;
    const cleanPhone = c.phone.replace(/[^0-9]/g, '');
    const phoneWithCountry = cleanPhone.startsWith('880') ? cleanPhone : '880' + cleanPhone.replace(/^0/, '');
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
    toast({ title: t('ownerChurn.waOpened'), description: c.name });
  };

  const customers = churn.data?.customers || [];

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <UserX className="w-6 h-6 text-primary" />
          {t('ownerChurn.title')}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">{t('ownerChurn.subtitle')}</p>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label>{t('ownerChurn.inactiveDays')}</Label>
            <Input
              type="number"
              value={days}
              onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 15))}
              className="w-24"
              min={1}
            />
          </div>
          <Button onClick={handleRun} disabled={churn.isPending || !restaurant?.id} className="gap-2">
            {churn.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {t('ownerChurn.findBtn')}
          </Button>
          {churn.data && (
            <Button variant="outline" onClick={handleRun} disabled={churn.isPending} size="icon">
              <RefreshCw className="w-4 h-4" />
            </Button>
          )}
        </div>
      </Card>

      {churn.isPending && (
        <Card className="p-8 text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
          <p className="text-sm text-muted-foreground mt-3">{t('ownerChurn.analyzing')}</p>
        </Card>
      )}

      {churn.data && customers.length === 0 && (
        <Card className="p-8 text-center">
          <p className="text-2xl">🎉</p>
          <p className="font-semibold mt-2">{t('ownerChurn.noneTitle')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ownerChurn.noneHint', { days })}</p>
        </Card>
      )}

      {customers.length > 0 && (
        <>
          <p className="text-sm font-semibold">
            {t('ownerChurn.summary', { count: customers.length, days })}
          </p>
          <div className="grid gap-3">
            {customers.map((c) => {
              const currentMessage = editedMessages[c.phone] ?? c.ai_message;
              return (
                <Card key={c.phone} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="font-bold flex items-center gap-2">
                        {c.name}
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold">
                          {t('ownerChurn.discountBadge', { percent: c.discount_percent })}
                        </span>
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                        <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{c.phone}</span>
                        <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{t('ownerChurn.daysAgo', { count: c.days_since_visit })}</span>
                        <span>{t('ownerChurn.visits', { count: c.visit_count })}</span>
                      </div>
                      {c.favorite_items.length > 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {t('ownerChurn.favorites', { items: c.favorite_items.join(', ') })}
                        </p>
                      )}
                    </div>
                  </div>
                  <Textarea
                    value={currentMessage}
                    onChange={(e) => setEditedMessages({ ...editedMessages, [c.phone]: e.target.value })}
                    rows={2}
                    className="text-sm"
                  />
                  <Button onClick={() => sendWhatsApp(c)} className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white">
                    <MessageCircle className="w-4 h-4" />
                    {t('ownerChurn.sendWA')}
                  </Button>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default Churn;
