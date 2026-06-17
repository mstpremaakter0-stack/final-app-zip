import { useEffect, useState, useCallback } from 'react';

const KEY = 'flavor-voice-muted';
const VOLUME_KEY = 'flavor-voice-volume';

export type VoiceVolumeLevel = 'low' | 'medium' | 'high';

const VOLUME_MAP: Record<VoiceVolumeLevel, number> = {
  low: 0.35,
  medium: 0.7,
  high: 1.0,
};

export const useVoiceMute = () => {
  const [muted, setMuted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(KEY) === '1';
  });

  useEffect(() => {
    localStorage.setItem(KEY, muted ? '1' : '0');
    window.dispatchEvent(new CustomEvent('voice-mute-change', { detail: muted }));
  }, [muted]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setMuted(e.newValue === '1');
    };
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      if (typeof detail === 'boolean') setMuted(detail);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('voice-mute-change', onCustom);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('voice-mute-change', onCustom);
    };
  }, []);

  const toggle = useCallback(() => setMuted((m) => !m), []);

  return { muted, setMuted, toggle };
};

export const useVoiceVolume = () => {
  const [level, setLevelState] = useState<VoiceVolumeLevel>(() => {
    if (typeof window === 'undefined') return 'high';
    const v = localStorage.getItem(VOLUME_KEY);
    return (v === 'low' || v === 'medium' || v === 'high') ? v : 'high';
  });
  const setLevel = useCallback((l: VoiceVolumeLevel) => {
    setLevelState(l);
    try { localStorage.setItem(VOLUME_KEY, l); } catch {}
    window.dispatchEvent(new CustomEvent('voice-volume-change', { detail: l }));
  }, []);
  return { level, setLevel };
};

// Synchronous helpers for non-React code (banglaVoice.ts)
export const isVoiceMuted = (): boolean => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(KEY) === '1';
};

export const getVoiceVolume = (): number => {
  if (typeof window === 'undefined') return 1.0;
  const v = localStorage.getItem(VOLUME_KEY);
  if (v === 'low' || v === 'medium' || v === 'high') return VOLUME_MAP[v];
  return 1.0;
};
