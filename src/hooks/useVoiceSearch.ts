import { useCallback, useEffect, useRef, useState } from 'react';

type SR = any;

export function useVoiceSearch(onResult: (text: string) => void, lang: string = 'bn-BD') {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const recRef = useRef<SR | null>(null);

  useEffect(() => {
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setSupported(!!Ctor);
  }, []);

  const start = useCallback(() => {
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec: SR = new Ctor();
      rec.lang = lang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      rec.onstart = () => setListening(true);
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      rec.onresult = (e: any) => {
        const t = e?.results?.[0]?.[0]?.transcript || '';
        if (t) onResult(String(t).trim());
      };
      recRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
    }
  }, [lang, onResult]);

  const stop = useCallback(() => {
    try { recRef.current?.stop?.(); } catch { /* ignore */ }
    setListening(false);
  }, []);

  return { supported, listening, start, stop };
}
