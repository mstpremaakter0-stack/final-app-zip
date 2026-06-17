import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { AlertTriangle, TrendingDown, FileText, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const VARIANCE_THRESHOLD = 100;

function bdDateString(d = new Date()): string {
  const bd = new Date(d.getTime() + 6 * 60 * 60 * 1000);
  return bd.toISOString().slice(0, 10);
}

interface Props {
  restaurantId: string;
}

export function DailyReportAlert({ restaurantId }: Props) {
  const { t } = useTranslation();
  const yesterday = (() => {
    const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return bdDateString(d);
  })();

  const { data: report } = useQuery({
    queryKey: ['daily-report-yesterday', restaurantId, yesterday],
    queryFn: async () => {
      const { data } = await supabase
        .from('daily_cash_reports')
        .select('id, report_date, grand_total, variance, cash_total, bkash_total, nagad_total, order_count')
        .eq('restaurant_id', restaurantId)
        .eq('report_date', yesterday)
        .maybeSingle();
      return data;
    },
    refetchInterval: 5 * 60 * 1000,
  });

  if (!report) return null;

  const variance = Number(report.variance ?? 0);
  const isShortage = variance < -VARIANCE_THRESHOLD;
  const isOverage = variance > VARIANCE_THRESHOLD;
  const hasIssue = isShortage || isOverage;

  return (
    <Card
      className={`p-4 mb-4 ${
        isShortage
          ? 'border-destructive bg-destructive/10'
          : isOverage
          ? 'border-amber-500 bg-amber-500/10'
          : 'border-primary/40 bg-primary/5'
      }`}
    >
      <div className="flex items-start gap-3">
        {isShortage ? (
          <AlertTriangle className="w-6 h-6 text-destructive shrink-0 mt-0.5" />
        ) : isOverage ? (
          <TrendingDown className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-6 h-6 text-primary shrink-0 mt-0.5" />
        )}
        <div className="flex-1 min-w-0">
          <h3 className={`font-bold ${isShortage ? 'text-destructive' : isOverage ? 'text-amber-700 dark:text-amber-400' : ''}`}>
            {t('ownerComp.yesterdayReport', { date: report.report_date })}
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2 text-xs">
            <div className="bg-background/60 rounded p-2">
              <p className="text-muted-foreground">{t('ownerComp.totalSales')}</p>
              <p className="font-bold text-base">৳{Number(report.grand_total).toFixed(0)}</p>
            </div>
            <div className="bg-background/60 rounded p-2">
              <p className="text-muted-foreground">{t('ownerComp.ordersLabel')}</p>
              <p className="font-bold text-base">{report.order_count}</p>
            </div>
            <div className="bg-background/60 rounded p-2">
              <p className="text-muted-foreground">{t('ownerComp.cashLabel')}</p>
              <p className="font-bold text-base">৳{Number(report.cash_total).toFixed(0)}</p>
            </div>
            <div className="bg-background/60 rounded p-2">
              <p className="text-muted-foreground">{t('ownerComp.digitalLabel')}</p>
              <p className="font-bold text-base">
                ৳{(Number(report.bkash_total) + Number(report.nagad_total)).toFixed(0)}
              </p>
            </div>
          </div>
          {hasIssue && (
            <p className={`text-sm font-bold mt-2 ${isShortage ? 'text-destructive' : 'text-amber-700 dark:text-amber-400'}`}>
              {isShortage
                ? t('ownerComp.shortageWarn', { amount: Math.abs(variance).toFixed(0) })
                : t('ownerComp.overage', { amount: variance.toFixed(0) })}
            </p>
          )}
          <Link
            to="/owner/daily-reports"
            className="inline-flex items-center gap-1 text-xs font-bold text-primary mt-2 hover:underline"
          >
            <FileText className="w-3 h-3" /> {t('ownerComp.viewAllReports')}
          </Link>
        </div>
      </div>
    </Card>
  );
}
