import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';

interface LastUpdatedBadgeProps {
  lastUpdatedAt: number;
  onRefresh: () => void;
  /** i18n namespace prefix that contains lastUpdatedJustNow / lastUpdatedMinutesAgo / refreshNow */
  i18nPrefix?: string;
}

export const LastUpdatedBadge = ({
  lastUpdatedAt,
  onRefresh,
  i18nPrefix = 'owner',
}: LastUpdatedBadgeProps) => {
  const { t } = useTranslation();
  const [, setTick] = useState(0);

  // Re-render every 30s so the "Xm ago" label stays accurate
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const minutes = Math.floor((Date.now() - lastUpdatedAt) / 60_000);
  const label =
    minutes < 1
      ? t(`${i18nPrefix}.lastUpdatedJustNow`)
      : t(`${i18nPrefix}.lastUpdatedMinutesAgo`, { count: minutes });

  return (
    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span>{label}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        onClick={onRefresh}
        aria-label={t(`${i18nPrefix}.refreshNow`)}
      >
        <RefreshCw className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};
