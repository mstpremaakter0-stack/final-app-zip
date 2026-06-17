import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Music2 } from 'lucide-react';

interface Props {
  restaurantId?: string;
}

interface RecentVote {
  song_id: string;
  title: string;
  artist: string | null;
  vote_count: number;
  last_vote_at: string;
}

const SHOW_MS = 90 * 1000;
const HIDE_MS = 7 * 60 * 1000;

export const MusicVoteTicker = ({ restaurantId }: Props) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const tick = (showing: boolean) => {
      setVisible(showing);
      timer = window.setTimeout(() => tick(!showing), showing ? SHOW_MS : HIDE_MS);
    };
    let timer = window.setTimeout(() => tick(false), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const { data = [] } = useQuery({
    queryKey: ['recent-music-votes', restaurantId],
    enabled: !!restaurantId && visible,
    refetchInterval: 10 * 60 * 1000,
    staleTime: 9 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_recent_music_votes', {
        _restaurant_id: restaurantId,
        _minutes: 10,
      });
      if (error) throw error;
      return (data ?? []) as RecentVote[];
    },
  });

  if (!visible || data.length === 0) return null;

  const fmt = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  const items = [...data, ...data];

  return (
    <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-r from-primary/10 via-background to-primary/5 py-2">
      <div className="flex items-center gap-2 px-3">
        <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-extrabold uppercase tracking-wider text-primary">
          <Music2 className="w-3.5 h-3.5" />
          {t('ownerComp.musicLiveVotes')}
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div className="flex gap-6 animate-ticker whitespace-nowrap will-change-transform">
            {items.map((v, i) => (
              <span key={`${v.song_id}-${i}`} className="text-xs font-semibold tabular-nums">
                🎵 <span className="text-foreground">{v.title}</span>
                {v.artist && <span className="text-muted-foreground"> · {v.artist}</span>}
                <span className="text-primary"> · {t('ownerComp.voteCount', { count: v.vote_count })}</span>
                <span className="text-muted-foreground"> · {fmt(v.last_vote_at)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
