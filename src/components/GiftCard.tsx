import { Sparkles, Star } from 'lucide-react';
import { forwardRef } from 'react';

interface Props {
  restaurantName: string;
  restaurantLogo?: string | null;
  prizeLabel: string;
  tagline: string;
  customerPhoneMasked: string;
  resultId: string;
}

export const GiftCard = forwardRef<HTMLDivElement, Props>(({
  restaurantName,
  restaurantLogo,
  prizeLabel,
  tagline,
  customerPhoneMasked,
  resultId,
}, ref) => {
  return (
    <div
      ref={ref}
      className="relative mx-auto max-w-sm rounded-3xl overflow-hidden shadow-2xl text-white"
      style={{
        background: 'linear-gradient(135deg, #4A0E2C 0%, #D6246E 50%, #FB923C 100%)',
        padding: '2px',
      }}
    >
      {/* Inner card with border */}
      <div
        className="relative rounded-3xl overflow-hidden p-6"
        style={{
          background: 'linear-gradient(135deg, #5C1638 0%, #B81E5C 60%, #E0497A 100%)',
        }}
      >
        {/* Decorative corner stars */}
        <Star className="absolute top-3 right-3 w-4 h-4 text-yellow-300 fill-yellow-300 opacity-60" />
        <Star className="absolute bottom-20 left-4 w-3 h-3 text-yellow-300 fill-yellow-300 opacity-50" />
        <Sparkles className="absolute top-20 right-6 w-5 h-5 text-yellow-200 opacity-70" />

        {/* Confetti dots */}
        <div className="absolute inset-0 opacity-20 pointer-events-none">
          {[...Array(25)].map((_, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-yellow-200"
              style={{
                width: `${3 + (i % 4) * 2}px`,
                height: `${3 + (i % 4) * 2}px`,
                top: `${(i * 41) % 100}%`,
                left: `${(i * 67) % 100}%`,
              }}
            />
          ))}
        </div>

        {/* Top brand bar */}
        <div className="relative z-10 flex items-center justify-between mb-4 pb-3 border-b border-white/20">
          <div className="flex items-center gap-1.5">
            <span className="text-base font-extrabold tracking-wider text-yellow-300">FLAVOR</span>
            <span className="text-base font-extrabold text-white">!</span>
          </div>
          <div className="flex items-center gap-1 bg-yellow-300/20 px-2 py-0.5 rounded-full">
            <Sparkles className="w-3 h-3 text-yellow-300" />
            <span className="text-[9px] font-bold tracking-widest text-yellow-200">GIFT CARD</span>
          </div>
        </div>

        {/* Restaurant info */}
        <div className="relative z-10 flex items-center gap-3 mb-5">
          {restaurantLogo ? (
            <img
              src={restaurantLogo}
              alt={restaurantName}
              crossOrigin="anonymous"
              className="w-14 h-14 rounded-full bg-white object-cover border-2 border-yellow-300 shadow-lg"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-yellow-300 flex items-center justify-center font-extrabold text-xl text-yellow-100">
              {restaurantName.charAt(0)}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] uppercase tracking-widest opacity-80">From</p>
            <p className="font-extrabold text-base leading-tight truncate">{restaurantName}</p>
          </div>
        </div>

        {/* Prize */}
        <div className="relative z-10 text-center my-6 py-4 bg-white/10 rounded-2xl border border-dashed border-yellow-300/60">
          <p className="text-[10px] uppercase tracking-[0.2em] text-yellow-200 mb-2">আপনি জিতেছেন 🎉</p>
          <p className="text-3xl font-black leading-tight text-white drop-shadow-lg">{prizeLabel}</p>
        </div>

        {/* Tagline */}
        <p className="relative z-10 text-center text-sm italic text-yellow-100/95 mb-5 leading-snug">
          "{tagline}"
        </p>

        {/* Footer */}
        <div className="relative z-10 border-t border-dashed border-white/30 pt-3 flex justify-between text-[10px] font-mono opacity-90">
          <span>📱 {customerPhoneMasked || 'Anonymous'}</span>
          <span className="font-bold">#{resultId.slice(0, 8).toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
});

GiftCard.displayName = 'GiftCard';
