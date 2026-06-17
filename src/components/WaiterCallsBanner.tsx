import { forwardRef } from 'react';
import { useWaiterCalls } from '@/hooks/useWaiterCalls';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bell, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  restaurantId: string | undefined;
  announce?: boolean;
  className?: string;
}

export const WaiterCallsBanner = forwardRef<HTMLDivElement, Props>(({ restaurantId, className }, ref) => {
  // Voice alerts handled globally by <GlobalAlerts /> in OwnerLayout
  const { data: calls = [], acknowledge } = useWaiterCalls(restaurantId, { announce: false });

  if (calls.length === 0) return null;

  return (
    <Card ref={ref} className={cn('p-4 mb-4 border-2 border-destructive bg-destructive/5 animate-pulse', className)}>
      <div className="flex items-center gap-2 mb-3">
        <Bell className="w-5 h-5 text-destructive" />
        <h3 className="font-extrabold text-destructive">
          {calls.length} Waiter Call{calls.length > 1 ? 's' : ''} — ওয়েটার ডাকছে!
        </h3>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
        {calls.map((c) => (
          <div key={c.id} className="bg-background rounded-lg p-3 border border-destructive/30">
            <p className="font-bold text-base">Table {c.table_number}</p>
            <p className="text-[11px] text-muted-foreground mb-2">
              {new Date(c.created_at).toLocaleTimeString()}
            </p>
            <Button size="sm" variant="outline" className="w-full h-7 text-xs" onClick={() => acknowledge(c.id)}>
              <Check className="w-3 h-3 mr-1" /> Done
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
});
WaiterCallsBanner.displayName = 'WaiterCallsBanner';
