import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bike, Phone } from 'lucide-react';
import { useOwnerRiderVisibility } from '@/hooks/useOwnerRiderVisibility';
import { useState } from 'react';

interface Props { restaurantId?: string; entryUserId?: string }

const ago = (iso: string | null) => {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s আগে`;
  if (s < 3600) return `${Math.round(s / 60)}m আগে`;
  return `${Math.round(s / 3600)}h আগে`;
};

export function ActiveRidersCard({ restaurantId, entryUserId }: Props) {
  const { data, isLoading } = useOwnerRiderVisibility(restaurantId, entryUserId);
  const [expanded, setExpanded] = useState(false);
  const riders = data?.onlineRiders || [];
  const free = riders.filter((r) => !r.busy).length;
  const busy = riders.filter((r) => r.busy).length;

  return (
    <Card className="p-4 mb-3 border-primary/20">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Bike className="w-4 h-4 text-primary" />
          <h3 className="font-bold text-sm">Active Riders</h3>
          <Badge variant="secondary" className="text-[10px]">{riders.length} online</Badge>
        </div>
        <div className="flex items-center gap-1 text-[11px]">
          <span className="text-green-600 dark:text-green-400 font-bold">🟢 {free} free</span>
          <span className="text-amber-600 dark:text-amber-400 font-bold">· 🟡 {busy} busy</span>
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-muted-foreground">লোড হচ্ছে...</p>
      ) : riders.length === 0 ? (
        <p className="text-xs text-muted-foreground">কোনো online rider নেই এখন।</p>
      ) : (
        <>
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {(expanded ? riders : riders.slice(0, 5)).map((r) => (
              <div key={r.id} className="flex items-center gap-2 text-xs border-b border-border/40 py-1.5 last:border-0">
                <span className="text-base">🛵</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold truncate">{r.name}</span>
                    {r.staleness === 'stale' && <Badge variant="destructive" className="text-[9px] py-0 px-1">🔴 stale</Badge>}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <a href={`tel:${r.phone}`} className="inline-flex items-center gap-0.5 hover:text-primary">
                      <Phone className="w-2.5 h-2.5" />{r.phone}
                    </a>
                    <span>· ping {ago(r.location_updated_at || r.last_ping_at)}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {r.active_order ? (
                    <>
                      <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-700 dark:text-amber-400">
                        {r.active_order.status}
                      </Badge>
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">#{r.active_order.order_code}</p>
                    </>
                  ) : (
                    <Badge variant="outline" className="text-[10px] border-green-500 text-green-700 dark:text-green-400">free</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
          {riders.length > 5 && (
            <button onClick={() => setExpanded((e) => !e)} className="text-[11px] text-primary font-semibold mt-2 hover:underline">
              {expanded ? 'কম দেখাও' : `সব দেখাও (${riders.length})`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
