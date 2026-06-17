import { useState } from 'react';
import { Music2, Check, Lock, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useMusicVibe, useCastMusicVote } from '@/hooks/useMusicVibe';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface Props {
  restaurantId: string;
  brandColor: string;
  inline?: boolean;
}

/**
 * Customer-facing music voting widget — collapsed by default into a small
 * floating icon so it doesn't push the menu down. Tap to expand into a sheet.
 */
export const MusicVibeVote = ({ restaurantId, brandColor, inline = false }: Props) => {
  const { t } = useTranslation();
  const { data, isLoading } = useMusicVibe(restaurantId);
  const cast = useCastMusicVote(restaurantId);
  const [open, setOpen] = useState(false);

  if (isLoading) return null;
  const songs = data?.songs ?? [];
  const eligible = data?.eligible ?? false;
  if (songs.length === 0) return null;

  const totalVotes = songs.reduce((s, x) => s + x.votes, 0);
  const topVotes = Math.max(...songs.map((s) => s.votes), 0);

  const onVote = (songId: string, voted: boolean) => {
    if (voted) {
      toast({ title: t('music.alreadyVoted') });
      return;
    }
    if (!eligible) {
      toast({
        title: t('music.cannotVote'),
        description: t('music.cannotVoteDesc'),
      });
      return;
    }
    cast.mutate(songId, {
      onSuccess: () => toast({ title: `🎵 ${t('music.voteRecorded')}`, description: t('music.thanksVote') }),
      onError: (err: any) => {
        const code = err?.code as string | undefined;
        const map: Record<string, { title: string; desc?: string }> = {
          no_recent_order: { title: t('music.noRecentOrder'), desc: t('music.noRecentOrderDesc') },
          already_voted: { title: t('music.alreadyVoted') },
          invalid_device: { title: t('music.invalidDevice') },
        };
        const m = (code && map[code]) || { title: t('music.voteFailed'), desc: err?.message };
        toast({ title: m.title, description: m.desc, variant: code === 'already_voted' ? 'default' : 'destructive' });
      },
    });
  };

  return (
    <>
      {/* Compact pill — inline with info bar chips when inline=true */}
      {inline ? (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold bg-card hover:opacity-90 transition shrink-0"
          style={{ borderColor: `${brandColor}40`, color: brandColor }}
          aria-label="Music vote"
        >
          <Music2 className="w-3 h-3" />
          <span>Vote</span>
          <span className="rounded-full bg-secondary px-1 text-[10px] font-semibold text-foreground">{totalVotes}</span>
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold shadow-sm bg-card hover:opacity-90 transition"
          style={{ borderColor: `${brandColor}40`, color: brandColor }}
          aria-label="Music vote"
        >
          <Music2 className="w-3.5 h-3.5" />
          🎵 {t('music.voteLabel')}
          <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-foreground">
            {totalVotes}
          </span>
        </button>
      )}

      {!open ? null : (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setOpen(false)}>
          <div
            className="w-full sm:max-w-md bg-card rounded-t-3xl sm:rounded-3xl overflow-hidden animate-in slide-in-from-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center gap-2 px-4 py-3 text-white"
              style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
            >
              <Music2 className="w-5 h-5" />
              <div className="flex-1">
                <p className="font-extrabold text-sm leading-tight">{t('music.whichSong')}</p>
                <p className="text-[11px] opacity-90">{t('music.voteCountToday', { count: totalVotes })}</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {!eligible && (
              <div className="px-3 pt-3">
                <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('music.lockedHint')}</span>
                </div>
              </div>
            )}

            <div className="p-3 space-y-2 max-h-[60vh] overflow-y-auto">
        {songs.map((song) => {
          const isTop = song.votes > 0 && song.votes === topVotes;
          const pct = totalVotes ? Math.round((song.votes / totalVotes) * 100) : 0;
          const disabled = !eligible || song.voted || cast.isPending;
          return (
            <div
              key={song.id}
              className={cn(
                'relative overflow-hidden rounded-xl border bg-background',
                isTop ? 'border-primary' : 'border-border',
              )}
            >
              <div
                className="absolute inset-y-0 left-0 opacity-15 transition-all"
                style={{ width: `${pct}%`, background: brandColor }}
              />
              <div className="relative flex items-center gap-3 p-2.5">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{song.title}</p>
                  {song.artist && <p className="text-xs text-muted-foreground truncate">{song.artist}</p>}
                </div>
                <div className="text-xs font-bold tabular-nums text-muted-foreground">
                  {song.votes} {pct ? `· ${pct}%` : ''}
                </div>
                <Button
                  size="sm"
                  variant={song.voted ? 'secondary' : 'default'}
                  disabled={disabled}
                  onClick={() => onVote(song.id, song.voted)}
                  className="h-8 px-3 text-xs font-bold"
                  style={!song.voted && eligible ? { backgroundColor: brandColor, color: 'white' } : undefined}
                >
                  {song.voted ? (
                    <><Check className="w-3.5 h-3.5 mr-1" />{t('music.voted')}</>
                  ) : !eligible ? (
                    <><Lock className="w-3.5 h-3.5 mr-1" />{t('music.locked')}</>
                  ) : (
                    t('music.vote')
                  )}
                </Button>
              </div>
            </div>
          );
        })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
