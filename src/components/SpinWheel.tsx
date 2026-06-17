import { useEffect, useRef, useState } from 'react';

export interface WheelSlot {
  label: string;
  color: string;
  isWinner?: boolean;
  matchKey?: string;
}

interface Props {
  slots: WheelSlot[];
  spinning: boolean;
  /** Index of the slot to land on. If null while spinning, wheel just spins idle. */
  landOn: number | null;
  onSpinEnd?: () => void;
}

export const SpinWheel = ({ slots, spinning, landOn, onSpinEnd }: Props) => {
  const [rotation, setRotation] = useState(0);
  const startedRef = useRef(false);
  const endedRef = useRef(false);
  const onSpinEndRef = useRef(onSpinEnd);
  useEffect(() => { onSpinEndRef.current = onSpinEnd; }, [onSpinEnd]);
  const slice = 360 / Math.max(slots.length, 1);

  useEffect(() => {
    if (!spinning) {
      startedRef.current = false;
      endedRef.current = false;
    }
  }, [spinning]);

  useEffect(() => {
    if (!spinning || landOn === null || slots.length === 0) return;
    if (startedRef.current) return;
    startedRef.current = true;
    endedRef.current = false;
    // Always add fresh rotation delta so transform changes even if landing slot is same as current
    const base = rotation - (rotation % 360);
    const target = base + 360 * 6 + (360 - (landOn * slice + slice / 2));
    const raf = requestAnimationFrame(() => setRotation(target));
    const t = window.setTimeout(() => {
      if (!endedRef.current) {
        endedRef.current = true;
        onSpinEndRef.current?.();
      }
    }, 5300);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning, landOn, slice, slots.length]);

  const radius = 150; // px, inside wheel
  const labelRadius = radius * 0.62;

  return (
    <div className="relative w-[340px] h-[340px] mx-auto">
      {/* Outer glow */}
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary/40 via-primary/10 to-primary/40 blur-3xl animate-pulse" />

      {/* Outer ring with light dots */}
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary via-primary/80 to-primary p-[8px] shadow-[0_0_60px_rgba(214,36,110,0.5)]">
        <div className="w-full h-full rounded-full bg-background relative">
          {[...Array(20)].map((_, i) => (
            <span
              key={i}
              className="absolute w-2.5 h-2.5 rounded-full bg-yellow-300 shadow-[0_0_8px_rgba(250,204,21,0.9)]"
              style={{
                top: '50%',
                left: '50%',
                transform: `translate(-50%, -50%) rotate(${i * 18}deg) translateY(-160px)`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Pointer at top */}
      <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-30">
        <div className="relative">
          <div className="w-0 h-0 border-l-[18px] border-r-[18px] border-t-[32px] border-l-transparent border-r-transparent border-t-primary drop-shadow-[0_4px_6px_rgba(0,0,0,0.4)]" />
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-yellow-300 border-2 border-primary shadow-md" />
        </div>
      </div>

      {/* Wheel disc */}
      <div className="absolute inset-4 rounded-full overflow-hidden shadow-inner border-4 border-primary/30">
        <svg
          viewBox="-160 -160 320 320"
          className="w-full h-full"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? 'transform 5s cubic-bezier(0.17, 0.67, 0.21, 0.99)' : 'none',
          }}
        >
          {slots.map((s, i) => {
            const startAngle = i * slice - 90; // start at top
            const endAngle = (i + 1) * slice - 90;
            const startRad = (startAngle * Math.PI) / 180;
            const endRad = (endAngle * Math.PI) / 180;
            const x1 = radius * Math.cos(startRad);
            const y1 = radius * Math.sin(startRad);
            const x2 = radius * Math.cos(endRad);
            const y2 = radius * Math.sin(endRad);
            const largeArc = slice > 180 ? 1 : 0;
            const path = `M 0 0 L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;

            // label position
            const midAngle = startAngle + slice / 2;
            const midRad = (midAngle * Math.PI) / 180;
            const lx = labelRadius * Math.cos(midRad);
            const ly = labelRadius * Math.sin(midRad);
            const labelRotation = midAngle + 90; // text along radius, readable from center outward

            return (
              <g key={i}>
                <path
                  d={path}
                  fill={s.color}
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth={1.5}
                />
                <g transform={`translate(${lx} ${ly}) rotate(${labelRotation})`}>
                  {(() => {
                    const display = s.label.length > 18 ? s.label.slice(0, 17) + '…' : s.label;
                    const fontSize = display.length > 14 ? 9 : display.length > 10 ? 10 : s.isWinner ? 12 : 11;
                    return (
                      <text
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={fontSize}
                        fontWeight={s.isWinner ? 800 : 600}
                        fill="white"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'rgba(0,0,0,0.55)',
                          strokeWidth: 2.5,
                          strokeLinejoin: 'round',
                        }}
                      >
                        {s.isWinner ? '🎁 ' : ''}
                        {display}
                      </text>
                    );
                  })()}
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Center hub */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-yellow-300 via-primary to-primary border-4 border-background shadow-2xl flex items-center justify-center text-3xl">
          🎁
        </div>
      </div>
    </div>
  );
};
