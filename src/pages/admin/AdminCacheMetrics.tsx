import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  readCacheSamples, clearCacheSamples,
  type CacheSample, type CacheStatus,
} from "@/lib/edgeCache";
import { Gauge, Trash2, Zap, AlertTriangle, RefreshCw } from "lucide-react";

const STATUS_ORDER: CacheStatus[] = [
  "HIT", "HIT-304", "STALE-REVALIDATING", "MISS", "MISS-304", "STALE-ON-ERROR", "UNKNOWN",
];

const STATUS_TONE: Record<CacheStatus, string> = {
  "HIT": "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "HIT-304": "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "STALE-REVALIDATING": "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "MISS": "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "MISS-304": "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "STALE-ON-ERROR": "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  "UNKNOWN": "bg-muted text-muted-foreground",
};

function pct(n: number, total: number) {
  if (!total) return "0%";
  return `${Math.round((n / total) * 100)}%`;
}

function fmtTime(ts: number) {
  return new Date(ts).toLocaleTimeString();
}

export default function AdminCacheMetrics() {
  const [samples, setSamples] = useState<CacheSample[]>(() => readCacheSamples());

  useEffect(() => {
    const refresh = () => setSamples(readCacheSamples());
    window.addEventListener("flavor:cache-sample", refresh);
    const t = setInterval(refresh, 4000);
    return () => {
      window.removeEventListener("flavor:cache-sample", refresh);
      clearInterval(t);
    };
  }, []);

  const stats = useMemo(() => {
    const byStatus = new Map<CacheStatus, number>();
    const byEndpoint = new Map<string, { total: number; hits: number; miss: number; ageSum: number; ageN: number; durSum: number }>();
    for (const s of samples) {
      byStatus.set(s.status, (byStatus.get(s.status) ?? 0) + 1);
      const e = byEndpoint.get(s.endpoint) ?? { total: 0, hits: 0, miss: 0, ageSum: 0, ageN: 0, durSum: 0 };
      e.total++;
      if (s.status.startsWith("HIT") || s.status === "STALE-REVALIDATING") e.hits++;
      if (s.status === "MISS" || s.status === "MISS-304") e.miss++;
      if (s.age != null) { e.ageSum += s.age; e.ageN++; }
      e.durSum += s.durationMs;
      byEndpoint.set(s.endpoint, e);
    }
    const total = samples.length;
    const hits = (byStatus.get("HIT") ?? 0) + (byStatus.get("HIT-304") ?? 0);
    const miss = (byStatus.get("MISS") ?? 0) + (byStatus.get("MISS-304") ?? 0);
    const stale = byStatus.get("STALE-REVALIDATING") ?? 0;
    const errFallback = byStatus.get("STALE-ON-ERROR") ?? 0;
    return { byStatus, byEndpoint, total, hits, miss, stale, errFallback };
  }, [samples]);

  const recent = useMemo(() => samples.slice(-50).reverse(), [samples]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Gauge className="h-6 w-6 text-primary" /> Cache Metrics
          </h1>
          <p className="text-sm text-muted-foreground">
            X-Cache / Age হেডার ভিত্তিক এই ব্রাউজার সেশনে edge cache hit-rate.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setSamples(readCacheSamples())}>
            <RefreshCw className="h-4 w-4 mr-1" /> Refresh
          </Button>
          <Button variant="destructive" size="sm" onClick={() => { clearCacheSamples(); setSamples([]); }}>
            <Trash2 className="h-4 w-4 mr-1" /> Clear
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Total samples" value={stats.total.toString()} />
        <Kpi label="Hit rate" value={pct(stats.hits + stats.stale, stats.total)} tone="emerald" icon={<Zap className="h-4 w-4" />} />
        <Kpi label="MISS rate" value={pct(stats.miss, stats.total)} tone="rose" />
        <Kpi label="Stale-on-error" value={stats.errFallback.toString()} tone={stats.errFallback ? "orange" : "muted"} icon={<AlertTriangle className="h-4 w-4" />} />
      </div>

      {/* Per-status breakdown */}
      <Card className="p-4 space-y-3">
        <h2 className="font-semibold text-sm">Status breakdown</h2>
        <div className="space-y-2">
          {STATUS_ORDER.map((st) => {
            const n = stats.byStatus.get(st) ?? 0;
            const p = stats.total ? (n / stats.total) * 100 : 0;
            return (
              <div key={st} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <Badge className={STATUS_TONE[st]} variant="secondary">{st}</Badge>
                  <span className="text-muted-foreground">{n} · {pct(n, stats.total)}</span>
                </div>
                <div className="h-1.5 rounded bg-muted overflow-hidden">
                  <div className="h-full bg-primary" style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
          {!stats.total && (
            <p className="text-xs text-muted-foreground">কোনো sample নেই। Customer ফ্লো ব্রাউজ করলে এখানে ডেটা আসবে।</p>
          )}
        </div>
      </Card>

      {/* Per-endpoint */}
      <Card className="p-4 space-y-3">
        <h2 className="font-semibold text-sm">Endpoint stats</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b">
                <th className="text-left py-2">Endpoint</th>
                <th className="text-right py-2">Calls</th>
                <th className="text-right py-2">Hit %</th>
                <th className="text-right py-2">Miss %</th>
                <th className="text-right py-2">Avg Age (s)</th>
                <th className="text-right py-2">Avg Latency (ms)</th>
              </tr>
            </thead>
            <tbody>
              {[...stats.byEndpoint.entries()].map(([ep, e]) => (
                <tr key={ep} className="border-b last:border-0">
                  <td className="py-2 font-mono">{ep}</td>
                  <td className="text-right">{e.total}</td>
                  <td className="text-right">{pct(e.hits, e.total)}</td>
                  <td className="text-right">{pct(e.miss, e.total)}</td>
                  <td className="text-right">{e.ageN ? Math.round(e.ageSum / e.ageN) : "—"}</td>
                  <td className="text-right">{e.total ? Math.round(e.durSum / e.total) : "—"}</td>
                </tr>
              ))}
              {!stats.byEndpoint.size && (
                <tr><td colSpan={6} className="text-center text-muted-foreground py-3">No data</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Recent samples */}
      <Card className="p-4 space-y-3">
        <h2 className="font-semibold text-sm">Recent samples (latest 50)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-muted-foreground">
              <tr className="border-b">
                <th className="text-left py-2">Time</th>
                <th className="text-left py-2">Endpoint</th>
                <th className="text-left py-2">Status</th>
                <th className="text-right py-2">Age (s)</th>
                <th className="text-right py-2">ms</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((s, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-1.5 text-muted-foreground">{fmtTime(s.ts)}</td>
                  <td className="font-mono">{s.endpoint}</td>
                  <td><Badge className={STATUS_TONE[s.status]} variant="secondary">{s.status}</Badge></td>
                  <td className="text-right">{s.age ?? "—"}</td>
                  <td className="text-right">{s.durationMs}</td>
                </tr>
              ))}
              {!recent.length && (
                <tr><td colSpan={5} className="text-center text-muted-foreground py-3">No samples</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Kpi({ label, value, tone = "muted", icon }: {
  label: string; value: string; tone?: "emerald" | "rose" | "orange" | "muted"; icon?: React.ReactNode;
}) {
  const toneCls = {
    emerald: "text-emerald-600 dark:text-emerald-400",
    rose: "text-rose-600 dark:text-rose-400",
    orange: "text-orange-600 dark:text-orange-400",
    muted: "text-foreground",
  }[tone];
  return (
    <Card className="p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground flex items-center gap-1">
        {icon} {label}
      </div>
      <div className={`text-2xl font-bold mt-1 ${toneCls}`}>{value}</div>
    </Card>
  );
}
