import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';

export interface MusicSong {
  id: string;
  restaurant_id: string;
  title: string;
  artist: string | null;
  is_active: boolean;
  sort_order: number;
}

/** Public: list of active songs for a restaurant + today's vote tallies + my-vote flags + eligibility */
export const useMusicVibe = (restaurantId?: string) => {
  return useQuery({
    queryKey: ['music-vibe', restaurantId],
    enabled: !!restaurantId,
    staleTime: 15_000,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const myDevice = getDeviceId();
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

      const [{ data: songs, error: e1 }, { data: votes, error: e2 }, { data: myOrder }] = await Promise.all([
        supabase
          .from('music_songs')
          .select('id,title,artist,sort_order')
          .eq('restaurant_id', restaurantId!)
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('music_votes')
          .select('song_id')
          .eq('restaurant_id', restaurantId!)
          .eq('vote_date', today),
        supabase
          .from('orders')
          .select('id')
          .eq('restaurant_id', restaurantId!)
          .eq('device_id', myDevice)
          .neq('status', 'cancelled')
          .gte('created_at', oneHourAgo)
          .limit(1)
          .maybeSingle(),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const counts = new Map<string, number>();
      (votes || []).forEach((v) => counts.set(v.song_id, (counts.get(v.song_id) || 0) + 1));
      const { data: myVotes } = await (supabase as any).rpc('get_my_music_votes', {
        _restaurant_id: restaurantId!,
        _device_id: myDevice,
        _date: today,
      });
      const myVotedSongs = new Set(((myVotes || []) as { song_id: string }[]).map((v) => v.song_id));
      return {
        eligible: !!myOrder,
        songs: (songs || []).map((s) => ({
          ...s,
          votes: counts.get(s.id) || 0,
          voted: myVotedSongs.has(s.id),
        })),
      };
    },
  });
};

/** Customer cast a vote — uses RPC with eligibility check (must have order in last 1 hour) */
export const useCastMusicVote = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (songId: string) => {
      if (!restaurantId) throw new Error('Restaurant required');
      const { data, error } = await (supabase as any).rpc('cast_music_vote', {
        _restaurant_id: restaurantId,
        _song_id: songId,
        _device_id: getDeviceId(),
      });
      if (error) throw error;
      const r = data as { success: boolean; error?: string };
      if (!r.success) {
        const err = new Error(r.error || 'vote_failed');
        (err as any).code = r.error;
        throw err;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['music-vibe', restaurantId] }),
  });
};

/** Owner: full song list (incl. inactive) */
export const useOwnerSongs = (restaurantId?: string) => {
  return useQuery({
    queryKey: ['owner-songs', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('music_songs')
        .select('id, restaurant_id, title, artist, is_active, sort_order, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data || []) as MusicSong[];
    },
  });
};

export const useSaveSong = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Partial<MusicSong> & { title: string }) => {
      if (!restaurantId) throw new Error('Restaurant required');
      if (s.id) {
        const { error } = await supabase
          .from('music_songs')
          .update({ title: s.title, artist: s.artist ?? null, is_active: s.is_active ?? true, sort_order: s.sort_order ?? 0 })
          .eq('id', s.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('music_songs').insert({
          restaurant_id: restaurantId,
          title: s.title,
          artist: s.artist ?? null,
          is_active: s.is_active ?? true,
          sort_order: s.sort_order ?? 0,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-songs', restaurantId] });
      qc.invalidateQueries({ queryKey: ['music-vibe', restaurantId] });
    },
  });
};

export const useDeleteSong = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('music_songs').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-songs', restaurantId] });
      qc.invalidateQueries({ queryKey: ['music-vibe', restaurantId] });
    },
  });
};

/** Owner dashboard: today's top voted song */
export const useTopVotedSong = (restaurantId?: string) => {
  return useQuery({
    queryKey: ['top-voted-song', restaurantId],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data: votes } = await supabase
        .from('music_votes')
        .select('song_id')
        .eq('restaurant_id', restaurantId!)
        .eq('vote_date', today);
      const counts = new Map<string, number>();
      (votes || []).forEach((v) => counts.set(v.song_id, (counts.get(v.song_id) || 0) + 1));
      if (counts.size === 0) return null;
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      const [topId, topVotes] = sorted[0];
      const { data: song } = await supabase
        .from('music_songs')
        .select('title,artist')
        .eq('id', topId)
        .maybeSingle();
      return song ? { ...song, votes: topVotes } : null;
    },
  });
};
