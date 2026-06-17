// Web Speech API দিয়ে বাংলা voice alert + Web Audio beep fallback
// Browser built-in, কোনো API key লাগে না
import { isVoiceMuted, getVoiceVolume } from '@/hooks/useVoiceMute';

// === MP3 notification sound (polished, guaranteed audible) ===
const SOUNDS = {
  order: '/sounds/new-order.mp3',
  waiter: '/sounds/waiter-call.mp3',
};

const audioCache: Record<string, HTMLAudioElement> = {};
const getAudio = (src: string): HTMLAudioElement | null => {
  if (typeof window === 'undefined') return null;
  if (!audioCache[src]) {
    const a = new Audio(src);
    a.preload = 'auto';
    a.volume = 1;
    audioCache[src] = a;
  }
  // Apply current volume level on every fetch (so changes take effect immediately)
  audioCache[src].volume = getVoiceVolume();
  return audioCache[src];
};

// === Web Audio API beep — guaranteed fallback when MP3 is blocked/slow ===
let audioCtx: AudioContext | null = null;
const getCtx = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    return audioCtx;
  } catch { return null; }
};

const tryResume = async (): Promise<boolean> => {
  const ctx = getCtx();
  if (!ctx) return false;
  if ((ctx.state as string) === 'running') return true;
  try {
    await ctx.resume();
  } catch {}
  return (ctx.state as string) === 'running';
};

// Auto-resume audio context whenever the tab becomes visible again
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      tryResume().catch(() => {});
    }
  });
}

const playBeep = (kind: 'order' | 'waiter') => {
  const ctx = getCtx();
  if (!ctx || ctx.state !== 'running') return false;
  try {
    const now = ctx.currentTime;
    const vol = getVoiceVolume();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(Math.max(0.05, 0.9 * vol), now + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    master.connect(ctx.destination);

    const tones = kind === 'order' ? [1046, 784, 1046] : [523, 659, 523, 659];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.35, now + i * 0.16 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.14);
      osc.connect(gain).connect(master);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.15);
    });
    return true;
  } catch (e) {
    console.warn('[voice] beep failed:', e);
    return false;
  }
};

// Default hard cap on total alert duration (chime + TTS) — 4 seconds
const MAX_ALERT_MS = 4000;
const MAX_CHIME_MS = 1800;
let activeStopTimer: ReturnType<typeof setTimeout> | null = null;
let activeRepeatTimer: ReturnType<typeof setInterval> | null = null;
// Per-order alert lock: same orderId won't restart an in-flight chime
let activeAlertKey: string | null = null;
const recentlyAlerted = new Map<string, number>(); // key -> expiresAt ms
const RECENT_TTL_MS = 60_000;

const stopAllAudio = () => {
  Object.values(audioCache).forEach((a) => {
    try { a.pause(); a.currentTime = 0; } catch {}
  });
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
};

// Fire-and-forget — beep plays instantly via Web Audio (zero network),
// MP3 starts in parallel without blocking. No await on play() so slow
// network can never delay the alert.
const playSound = (kind: 'order' | 'waiter'): boolean => {
  // Try to resume context but don't await — beep needs running state, MP3 doesn't
  tryResume().catch(() => {});
  const beepOk = playBeep(kind);
  const a = getAudio(SOUNDS[kind]);
  if (a) {
    try {
      a.pause();
      a.currentTime = 0;
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch((e) => console.warn('[voice] mp3 blocked, beep fallback:', e?.message));
      }
      setTimeout(() => {
        try { a.pause(); a.currentTime = 0; } catch {}
      }, MAX_CHIME_MS);
    } catch (e) {
      console.warn('[voice] sound failed:', e);
    }
  }
  return beepOk;
};

// === TTS ===
const speak = (text: string, lang = 'bn-BD'): boolean => {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    console.warn('[voice] speechSynthesis not available');
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = 0.95;
    utter.pitch = 1;
    utter.volume = getVoiceVolume();

    const voices = window.speechSynthesis.getVoices();
    const bn = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
    const hi = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
    const en = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (bn) utter.voice = bn;
    else if (hi) utter.voice = hi;
    else if (en) utter.voice = en;

    utter.onerror = (e) => console.warn('[voice] TTS error:', e.error);
    utter.onstart = () => console.log('[voice] speaking:', text.slice(0, 30), '| voice:', utter.voice?.name ?? 'default');

    window.speechSynthesis.speak(utter);
    return true;
  } catch (e) {
    console.warn('[voice] speak failed:', e);
    return false;
  }
};

// Pre-load voices (Chrome quirk)
if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    const v = window.speechSynthesis.getVoices();
    console.log('[voice] voices loaded:', v.length, '| bn:', v.filter((x) => x.lang.toLowerCase().startsWith('bn')).map((x) => x.name));
  };
}

interface AnnounceOpts { repeatMs?: number; maxMs?: number; alertKey?: string }

const announce = (text: string, kind: 'order' | 'waiter', force: boolean, opts: AnnounceOpts = {}) => {
  if (!force && isVoiceMuted()) return;
  const key = opts.alertKey;
  if (key) {
    const now = Date.now();
    // Same order is already ringing → ignore
    if (activeAlertKey === key) return;
    // Or was alerted very recently → ignore re-trigger
    const exp = recentlyAlerted.get(key);
    if (exp && exp > now) return;
    // GC expired entries
    for (const [k, v] of recentlyAlerted) if (v <= now) recentlyAlerted.delete(k);
  }
  stopVoiceAlert();
  if (key) activeAlertKey = key;
  const soundPlayed = playSound(kind);
  setTimeout(() => speak(text), soundPlayed ? 350 : 50);
  const maxMs = opts.maxMs ?? MAX_ALERT_MS;
  if (opts.repeatMs && opts.repeatMs > 0) {
    activeRepeatTimer = setInterval(() => {
      playSound(kind);
      setTimeout(() => speak(text), 350);
    }, opts.repeatMs);
  }
  activeStopTimer = setTimeout(() => { stopVoiceAlert(); }, maxMs);
};

export const stopVoiceAlert = () => {
  if (activeStopTimer) { clearTimeout(activeStopTimer); activeStopTimer = null; }
  if (activeRepeatTimer) { clearInterval(activeRepeatTimer); activeRepeatTimer = null; }
  if (activeAlertKey) {
    recentlyAlerted.set(activeAlertKey, Date.now() + RECENT_TTL_MS);
    activeAlertKey = null;
  }
  stopAllAudio();
};

/** Force-clear lock for a specific order (e.g. when owner acts on it). */
export const clearAlertLock = (alertKey: string) => {
  if (activeAlertKey === alertKey) stopVoiceAlert();
  recentlyAlerted.set(alertKey, Date.now() + RECENT_TTL_MS);
};

export const announceNewOrder = (tableNumber: number, force = false, alertKey?: string) => {
  const t = convertToBanglaDigits(tableNumber);
  announce(`আপনার একটি নতুন অর্ডার এসেছে। টেবিল নম্বর ${t}।`, 'order', force, { repeatMs: 6000, maxMs: 30000, alertKey });
};

export const announceNewOnlineOrder = (
  _fulfillment: 'delivery' | 'pickup' | 'preorder_delivery' | 'preorder_pickup' = 'delivery',
  force = false,
  alertKey?: string,
) => {
  // Owner side: play the SAME single short chime as a regular new order — no TTS, no looping.
  // Just the 4s order sound. Rider app handles its own looping alert.
  if (!force && isVoiceMuted()) return;
  const key = alertKey;
  if (key) {
    const now = Date.now();
    if (activeAlertKey === key) return;
    const exp = recentlyAlerted.get(key);
    if (exp && exp > now) return;
  }
  stopVoiceAlert();
  if (key) activeAlertKey = key;
  playSound('order');
  activeStopTimer = setTimeout(() => { stopVoiceAlert(); }, MAX_ALERT_MS);
};

export const announceWaiterCall = (tableNumber: number, force = false) => {
  const t = convertToBanglaDigits(tableNumber);
  announce(`টেবিল নম্বর ${t} থেকে ডাকছে। ওই টেবিলে ওয়েটার প্রয়োজন।`, 'waiter', force);
};

export const announceSpinWin = (tableNumber: number, prizeLabel: string, force = false) => {
  const t = convertToBanglaDigits(tableNumber);
  announce(`টেবিল নম্বর ${t} থেকে একজন কাস্টমার ${prizeLabel} জিতেছেন!`, 'order', force);
};

export const announceReservation = (customerName: string, partySize: number, force = false) => {
  const p = convertToBanglaDigits(partySize);
  announce(`নতুন টেবিল বুকিং! ${customerName}, ${p} জন।`, 'order', force);
};

export const announceRiderEvent = (
  event: 'accepted' | 'picked_up' | 'on_the_way' | 'delivered' | 'rejected_all' | 'sos',
  riderName: string,
  force = false,
) => {
  const msg =
    event === 'accepted'   ? `${riderName} অর্ডার accept করেছেন।`
  : event === 'picked_up'  ? `${riderName} অর্ডার পিকআপ করেছেন।`
  : event === 'on_the_way' ? `${riderName} কাস্টমারের দিকে রওনা হয়েছেন।`
  : event === 'delivered'  ? `${riderName} অর্ডার ডেলিভার করেছেন।`
  : event === 'sos'        ? `সতর্ক! ${riderName} SOS পাঠিয়েছেন।`
  :                          'কোনো রাইডার অর্ডার নেননি। আবার রাইডার ডাকুন।';
  announce(msg, event === 'sos' || event === 'rejected_all' ? 'waiter' : 'order', force);
};

const convertToBanglaDigits = (n: number): string => {
  const map = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(n).split('').map((d) => map[Number(d)] ?? d).join('');
};

// Browser এর autoplay policy এর জন্য — first user interaction এ unlock
export const isVoiceUnlocked = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ctx = getCtx();
  return !!ctx && ctx.state === 'running';
};

export const unlockVoice = async (): Promise<boolean> => {
  if (typeof window === 'undefined') return false;

  try {
    const ctx = getCtx();
    if (!ctx) return false;

    // Resume context — must complete before we trust unlocked state
    if (ctx.state !== 'running') {
      try { await ctx.resume(); } catch {}
    }

    // Warm MP3 audio elements (silent play+pause)
    (Object.keys(SOUNDS) as Array<keyof typeof SOUNDS>).forEach((k) => {
      const a = getAudio(SOUNDS[k]);
      if (!a) return;
      try {
        a.load();
        const prev = a.volume;
        a.volume = 0.001;
        const p = a.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { a.pause(); a.currentTime = 0; a.volume = prev; })
           .catch(() => { a.volume = prev; });
        }
      } catch {}
    });

    // Warm TTS engine
    if (window.speechSynthesis) {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch {}
    }

    const ok = ctx.state === 'running';
    if (ok) console.log('[voice] unlocked');
    return ok;
  } catch (e) {
    console.warn('[voice] unlock failed:', e);
    return false;
  }
};
