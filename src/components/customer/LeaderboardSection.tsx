import { useState } from 'react';
import { Trophy, Crown, Medal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMembershipLeaderboard, useRestaurantTopSpenders } from '@/hooks/useMemberships';

interface Props { phone?: string; brandColor: string; restaurantId?: string }

const rankIcon = (rank: number) => {
  if (rank === 1) return <Crown className="w-4 h-4 text-yellow-500" />;
  if (rank === 2) return <Medal className="w-4 h-4 text-gray-400" />;
  if (rank === 3) return <Medal className="w-4 h-4 text-amber-700" />;
  return <span className="text-xs font-bold text-muted-foreground w-4 text-center">{rank}</span>;
};

export const LeaderboardSection = ({ phone, brandColor, restaurantId }: Props) => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'global' | 'local'>(restaurantId ? 'local' : 'global');
  const { data: globalRows = [] } = useMembershipLeaderboard(phone);
  const { data: localRows = [] } = useRestaurantTopSpenders(restaurantId, phone);

  return (
    <div className="rounded-2xl border border-border bg-background overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center gap-2">
        <Trophy className="w-4 h-4" style={{ color: brandColor }} />
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t('leaderboardC.title')}</h3>
      </div>

      <div className="flex border-b border-border">
        {restaurantId && (
          <button
            onClick={() => setTab('local')}
            className={`flex-1 py-2 text-xs font-bold ${tab === 'local' ? 'border-b-2' : 'text-muted-foreground'}`}
            style={tab === 'local' ? { borderColor: brandColor, color: brandColor } : {}}
          >
            {t('leaderboardC.thisRestaurant')}
          </button>
        )}
        <button
          onClick={() => setTab('global')}
          className={`flex-1 py-2 text-xs font-bold ${tab === 'global' ? 'border-b-2' : 'text-muted-foreground'}`}
          style={tab === 'global' ? { borderColor: brandColor, color: brandColor } : {}}
        >
          {t('leaderboardC.globalCards')}
        </button>
      </div>

      <div className="p-3">
        {tab === 'global' ? (
          globalRows.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">{t('leaderboardC.noCards')}</p>
          ) : (
            <div className="space-y-1.5">
              {globalRows.slice(0, 10).map((r) => (
                <div
                  key={r.rank}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${r.is_me ? 'bg-primary/10 border border-primary/30' : ''}`}
                >
                  <div className="w-6 flex justify-center">{rankIcon(Number(r.rank))}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{r.masked_phone} {r.is_me && <span className="text-[10px] text-primary">· {t('leaderboardC.you')}</span>}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {r.gold_count > 0 && <>🥇 {r.gold_count} Gold </>}
                      {r.platinum_count > 0 && <>💎 {r.platinum_count} Platinum </>}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold" style={{ color: brandColor }}>{r.card_count}</span>
                </div>
              ))}
            </div>
          )
        ) : (
          localRows.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">{t('leaderboardC.noOrders')}</p>
          ) : (
            <div className="space-y-1.5">
              {localRows.slice(0, 10).map((r) => (
                <div
                  key={r.rank}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${r.is_me ? 'bg-primary/10 border border-primary/30' : ''}`}
                >
                  <div className="w-6 flex justify-center">{rankIcon(Number(r.rank))}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{r.masked_phone} {r.is_me && <span className="text-[10px] text-primary">· {t('leaderboardC.you')}</span>}</p>
                    <p className="text-[10px] text-muted-foreground">{r.order_count} {t('leaderboardC.orders')}</p>
                  </div>
                  <span className="text-sm font-extrabold" style={{ color: brandColor }}>৳{Number(r.total_spent).toFixed(0)}</span>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
