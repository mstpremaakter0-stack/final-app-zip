import { useEffect, useMemo, useRef, useState } from 'react';
import { getAdSlides, type AdSlide, type PlatformAd } from '@/hooks/usePlatformAds';
import { imgBanner } from '@/lib/imageTransform';

interface FlatSlide extends AdSlide {
  adId: string;
  link: string | null;
  title: string;
  key: string;
}

interface Props {
  ads: PlatformAd[];
  intervalMs?: number;
  className?: string;
  aspectClass?: string;
}

/**
 * Auto-rotating ads carousel. Each ad can contain multiple slides
 * (image or video). All slides are flattened into one continuous
 * left→right sequence: Ad1-s1, Ad1-s2, ..., Ad2-s1, ... then loops.
 */
export const AdsCarousel = ({
  ads,
  intervalMs = 4000,
  className = '',
  aspectClass = 'aspect-[16/7] sm:aspect-[21/6] md:aspect-[24/5]',
}: Props) => {
  const slides = useMemo<FlatSlide[]>(() => {
    const out: FlatSlide[] = [];
    ads.forEach((ad) => {
      getAdSlides(ad).forEach((s, i) => {
        out.push({
          ...s,
          adId: ad.id,
          link: ad.link_url,
          title: ad.title,
          key: `${ad.id}-${i}`,
        });
      });
    });
    return out;
  }, [ads]);

  const [idx, setIdx] = useState(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => {
      if (pausedRef.current) return;
      setIdx((i) => (i + 1) % slides.length);
    }, intervalMs);
    return () => clearInterval(t);
  }, [slides.length, intervalMs]);

  if (!slides.length) return null;

  const renderMedia = (s: FlatSlide, eager: boolean) =>
    s.type === 'video' ? (
      <video
        src={s.url}
        autoPlay
        muted
        loop
        playsInline
        preload={eager ? 'auto' : 'metadata'}
        className="w-full h-full object-cover"
      />
    ) : (
      <img
        src={imgBanner(s.url)}
        alt={s.title}
        loading={eager ? 'eager' : 'lazy'}
        className="w-full h-full object-cover"
      />
    );

  if (slides.length === 1) {
    const s = slides[0];
    return (
      <a
        href={s.link || '#'}
        target="_blank"
        rel="noreferrer"
        className={`block w-full rounded-2xl overflow-hidden border border-border relative ${aspectClass} ${className}`}
      >
        <div className="absolute inset-0">{renderMedia(s, true)}</div>
        <span className="absolute top-2 right-2 bg-background/80 backdrop-blur-sm text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded font-medium">
          Ad
        </span>
      </a>
    );
  }

  return (
    <div
      className={`relative w-full rounded-2xl overflow-hidden border border-border bg-muted ${aspectClass} ${className}`}
      onMouseEnter={() => (pausedRef.current = true)}
      onMouseLeave={() => (pausedRef.current = false)}
      onTouchStart={() => (pausedRef.current = true)}
      onTouchEnd={() => setTimeout(() => (pausedRef.current = false), 2500)}
      role="region"
      aria-roledescription="carousel"
      aria-label="Promotional ads"
    >
      <div
        className="absolute inset-0 flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${idx * 100}%)` }}
      >
        {slides.map((s, i) => (
          <a
            key={s.key}
            href={s.link || '#'}
            target="_blank"
            rel="noreferrer"
            className="relative shrink-0 w-full h-full block"
            aria-hidden={i !== idx}
            tabIndex={i === idx ? 0 : -1}
          >
            {renderMedia(s, i === 0)}
          </a>
        ))}
      </div>

      <span className="absolute top-2 right-2 bg-background/80 backdrop-blur-sm text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded font-medium z-10">
        Ad
      </span>

      <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5 z-10">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Go to slide ${i + 1}`}
            aria-current={i === idx}
            onClick={() => setIdx(i)}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === idx ? 'w-5 bg-white shadow-sm' : 'w-1.5 bg-white/60 hover:bg-white/80'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
