import { usePricingSettings } from '@/hooks/useDeliveryPricing';
import { Flame } from 'lucide-react';

function isWithin(now: Date, start: string, end: string) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const m = now.getHours() * 60 + now.getMinutes();
  return m >= sh * 60 + sm && m <= eh * 60 + em;
}

export function useSurgeStatus() {
  const { data } = usePricingSettings();
  if (!data || !data.peak_hour_enabled) return null;
  const now = new Date();
  if (isWithin(now, data.peak_lunch_start, data.peak_lunch_end)) {
    return { active: true, reason: 'লাঞ্চ পিক', multiplier: Number(data.peak_surge_multiplier) };
  }
  if (isWithin(now, data.peak_dinner_start, data.peak_dinner_end)) {
    return { active: true, reason: 'ডিনার পিক', multiplier: Number(data.peak_surge_multiplier) };
  }
  return null;
}

export default function SurgeBadge({ compact = false }: { compact?: boolean }) {
  const surge = useSurgeStatus();
  if (!surge) return null;
  return (
    <div className={`flex items-center gap-2 rounded-lg border border-orange-300 bg-orange-50 text-orange-700 ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-xs'}`}>
      <Flame className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      <span className="font-semibold">🔥 পিক আওয়ার surge চলছে — {surge.reason}</span>
      <span className="ml-auto font-bold">×{surge.multiplier}</span>
    </div>
  );
}
