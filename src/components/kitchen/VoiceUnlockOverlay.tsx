import { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { isVoiceUnlocked, unlockVoice } from '@/lib/banglaVoice';

/**
 * Safety-net overlay for the kitchen display.
 * Shows ONLY if the AudioContext is not running (rare — login keypad usually
 * unlocks it). A single tap anywhere on the overlay unlocks voice forever
 * for this session. Auto-hides once unlocked.
 */
export const VoiceUnlockOverlay = () => {
  const [unlocked, setUnlocked] = useState<boolean>(() => isVoiceUnlocked());

  useEffect(() => {
    if (unlocked) return;
    // Re-check every 2s in case something else unlocked the context
    const interval = setInterval(() => {
      if (isVoiceUnlocked()) setUnlocked(true);
    }, 2000);

    // Also unlock on ANY user interaction on the page
    const handler = () => {
      void unlockVoice().then((ok) => { if (ok) setUnlocked(true); });
    };
    window.addEventListener('pointerdown', handler, { once: false });
    window.addEventListener('keydown', handler, { once: false });

    return () => {
      clearInterval(interval);
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    };
  }, [unlocked]);

  if (unlocked) return null;

  return (
    <button
      type="button"
      onClick={() => unlockVoice().then((ok) => { if (ok) setUnlocked(true); })}
      className="fixed inset-0 z-[200] bg-background/90 backdrop-blur-sm flex flex-col items-center justify-center gap-4 cursor-pointer animate-in fade-in"
      aria-label="Enable sound"
    >
      <div className="w-24 h-24 rounded-full bg-primary/15 grid place-items-center animate-pulse">
        <Volume2 className="w-12 h-12 text-primary" />
      </div>
      <p className="text-2xl font-extrabold text-center px-6">
        🔊 Sound চালু করতে এখানে Tap করুন
      </p>
      <p className="text-sm text-muted-foreground text-center px-6 max-w-md">
        Browser এর নিয়ম অনুযায়ী একবার screen এ touch দিতে হবে — তারপর সারাদিন automatic Bangla voice + chime বাজবে।
      </p>
    </button>
  );
};
