import { useState } from 'react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useOwnerSongs, useSaveSong, useDeleteSong, useTopVotedSong } from '@/hooks/useMusicVibe';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Card } from '@/components/ui/card';
import { Music2, Plus, Trash2, Trophy } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { FeatureGate } from '@/components/FeatureGate';

const MusicVibeInner = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: songs = [], isLoading } = useOwnerSongs(restaurant?.id);
  const { data: topSong } = useTopVotedSong(restaurant?.id);
  const save = useSaveSong(restaurant?.id);
  const remove = useDeleteSong(restaurant?.id);

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');

  const onAdd = () => {
    if (!title.trim()) return toast({ title: t('ownerMusic.songNameRequired'), variant: 'destructive' });
    save.mutate(
      { title: title.trim(), artist: artist.trim() || null, sort_order: songs.length },
      {
        onSuccess: () => {
          setTitle('');
          setArtist('');
          toast({ title: t('ownerMusic.songAdded') });
        },
        onError: (e: any) => toast({ title: t('ownerMusic.failed'), description: e?.message, variant: 'destructive' }),
      },
    );
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <div className="flex items-center gap-2">
        <Music2 className="w-5 h-5 text-primary" />
        <div>
          <h2 className="text-lg font-extrabold">{t('ownerMusic.title')}</h2>
          <p className="text-xs text-muted-foreground">{t('ownerMusic.subtitle')}</p>
        </div>
      </div>

      {topSong && (
        <Card className="p-3 flex items-center gap-3 bg-gradient-to-r from-primary/10 to-transparent border-primary/30">
          <Trophy className="w-5 h-5 text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">{t('ownerMusic.topPick')}</p>
            <p className="font-bold truncate">{topSong.title}{topSong.artist ? ` · ${topSong.artist}` : ''}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-extrabold leading-none">{topSong.votes}</p>
            <p className="text-[10px] text-muted-foreground">{t('ownerMusic.votes')}</p>
          </div>
        </Card>
      )}

      <Card className="p-3 space-y-2">
        <p className="text-sm font-semibold">{t('ownerMusic.addNew')}</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input placeholder={t('ownerMusic.songName')} value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input placeholder={t('ownerMusic.artist')} value={artist} onChange={(e) => setArtist(e.target.value)} />
          <Button onClick={onAdd} disabled={save.isPending} className="gap-1">
            <Plus className="w-4 h-4" />{t('ownerMusic.add')}
          </Button>
        </div>
      </Card>

      <div className="space-y-2">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">{t('ownerMusic.loading')}</p>
        ) : songs.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            {t('ownerMusic.empty')}
          </Card>
        ) : (
          songs.map((song) => (
            <Card key={song.id} className="p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <Input
                  className="font-semibold border-0 px-0 h-auto py-0 focus-visible:ring-0 shadow-none"
                  defaultValue={song.title}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== song.title) save.mutate({ id: song.id, title: v, artist: song.artist, is_active: song.is_active, sort_order: song.sort_order });
                  }}
                />
                <Input
                  className="text-xs text-muted-foreground border-0 px-0 h-auto py-0 focus-visible:ring-0 shadow-none mt-0.5"
                  defaultValue={song.artist || ''}
                  placeholder={t('ownerMusic.artist')}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== (song.artist || '')) save.mutate({ id: song.id, title: song.title, artist: v || null, is_active: song.is_active, sort_order: song.sort_order });
                  }}
                />
              </div>
              <Switch
                checked={song.is_active}
                onCheckedChange={(v) => save.mutate({ id: song.id, title: song.title, artist: song.artist, is_active: v, sort_order: song.sort_order })}
              />
              <Button
                size="icon"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (confirm(t('ownerMusic.deleteConfirm', { title: song.title }))) remove.mutate(song.id);
                }}
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

const MusicVibe = () => (
  <FeatureGate feature="music_vibe" blockEntirePage title="🎵 Music Vibe">
    <MusicVibeInner />
  </FeatureGate>
);

export default MusicVibe;
