import { useEffect, useMemo, useState } from "react";
import { Phone, CheckCircle2, Clock, AlertTriangle, PhoneCall, RotateCcw, Wifi, QrCode } from "lucide-react";
import { useLateOrders, type LateOrder } from "@/hooks/useLateOrders";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useQueryClient } from "@tanstack/react-query";

const SNOOZE_KEY = "admin_late_snooze_v1";
const CALLED_KEY = "admin_late_called_v1";
const SNOOZE_MS = 2 * 60 * 1000;
const DONE_TTL_MS = 60 * 60 * 1000;
const CALLED_TTL_MS = 6 * 60 * 60 * 1000;

type Snooze = Record<string, number>;

function readMap(key: string, ttlMs: number): Snooze {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "{}") as Snooze;
    const now = Date.now();
    const cleaned: Snooze = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "number" && v > now - ttlMs) cleaned[k] = v;
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeMap(key: string, map: Snooze) {
  try { localStorage.setItem(key, JSON.stringify(map)); } catch {}
}

function minutesAgo(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}

function SourceBadge({ source }: { source: string | null }) {
  if (source === "entry") {
    return (
      <Badge variant="outline" className="border-blue-500 text-blue-700 dark:text-blue-400 gap-1 text-[10px]">
        <Wifi className="w-3 h-3" /> Online Hub
      </Badge>
    );
  }
  if (source === "qr") {
    return (
      <Badge variant="outline" className="border-orange-500 text-orange-700 dark:text-orange-400 gap-1 text-[10px]">
        <QrCode className="w-3 h-3" /> QR Dine-in
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-purple-500 text-purple-700 dark:text-purple-400 gap-1 text-[10px]">
      <QrCode className="w-3 h-3" /> QR/Public
    </Badge>
  );
}

export default function AdminLateOrders() {
  const qc = useQueryClient();
  const [limit, setLimit] = useState(30);
  const { data, isLoading, isFetching, refetch } = useLateOrders(limit);
  const rows = data?.rows ?? [];
  const totalPending = data?.totalPending ?? 0;
  const fetchedAt = data?.fetchedAt ?? 0;

  const [snooze, setSnooze] = useState<Snooze>(() => readMap(SNOOZE_KEY, SNOOZE_MS));
  const [done, setDone] = useState<Snooze>(() => readMap("admin_late_done_v1", DONE_TTL_MS));
  const [called, setCalled] = useState<Snooze>(() => readMap(CALLED_KEY, CALLED_TTL_MS));
  const [callCount, setCallCount] = useState<Record<string, number>>({});

  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  const visible = useMemo(() => {
    const now = Date.now();
    return rows.filter((o) => {
      if (done[o.id] && done[o.id] > now) return false;
      if (snooze[o.id] && snooze[o.id] > now) return false;
      return true;
    });
  }, [rows, snooze, done]);

  const markCalled = (id: string) => {
    const next = { ...called, [id]: Date.now() + CALLED_TTL_MS };
    setCalled(next);
    writeMap(CALLED_KEY, next);
    setCallCount((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  const handleCall = (o: LateOrder) => {
    if (!o.restaurant_phone) return;
    markCalled(o.id);
    window.location.href = `tel:${o.restaurant_phone}`;
  };

  const handleRecall = (o: LateOrder) => {
    if (!o.restaurant_phone) return;
    markCalled(o.id);
    window.location.href = `tel:${o.restaurant_phone}`;
  };

  const handleCompleted = (id: string) => {
    const next = { ...done, [id]: Date.now() + DONE_TTL_MS };
    setDone(next);
    writeMap("admin_late_done_v1", next);
    qc.invalidateQueries({ queryKey: ["late-orders"] });
    refetch();
  };

  const handleSnooze = (id: string) => {
    const next = { ...snooze, [id]: Date.now() + SNOOZE_MS };
    setSnooze(next);
    writeMap(SNOOZE_KEY, next);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-destructive" />
            Late Orders — Restaurant Receive করেনি
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            ৫ মিনিটের পরেও যে order গুলো restaurant accept করেনি। Owner কে call দিয়ে জানান।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="destructive" className="text-base px-3 py-1">
            {visible.length} টি late
          </Badge>
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            🔄 {isFetching ? "..." : "Refresh"}
          </Button>
        </div>
      </div>

      <div className="text-xs text-muted-foreground border rounded-md px-3 py-2 bg-muted/30">
        মোট pending order: <b>{totalPending}</b> · এর মধ্যে ৫ মিনিটের বেশি পুরনো: <b>{rows.length}</b>
        {fetchedAt > 0 && <> · last sync: {new Date(fetchedAt).toLocaleTimeString()}</>}
        <> · auto-refresh প্রতি ৩০ সেকেন্ডে</>
      </div>

      {isLoading && <div className="text-center py-12 text-muted-foreground">লোড হচ্ছে…</div>}

      {!isLoading && visible.length === 0 && (
        <Card className="p-8 text-center">
          <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-3" />
          <p className="font-semibold">সব order সময়মতো receive হয়েছে ✅</p>
          <p className="text-sm text-muted-foreground mt-1">
            {totalPending === 0
              ? "এখন কোনো pending order নেই।"
              : `${totalPending} টি pending আছে, কিন্তু কোনোটাই এখনো ৫ মিনিট পার করেনি।`}
          </p>
        </Card>
      )}

      <div className="space-y-3">
        {visible.map((o) => {
          const mins = minutesAgo(o.created_at);
          const wasCalled = called[o.id] && called[o.id] > Date.now();
          const totalCalls = callCount[o.id] || 0;

          return (
            <Card key={o.id} className="p-4 border-l-4 border-l-destructive">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-base">#{o.order_code}</span>
                    <Badge variant="destructive" className="gap-1">
                      <Clock className="w-3 h-3" />
                      {mins} মিনিট আগে
                    </Badge>
                    <SourceBadge source={o.source} />
                    {wasCalled && (
                      <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400 gap-1">
                        <PhoneCall className="w-3 h-3" />
                        {totalCalls > 1 ? `${totalCalls}x call` : "call দেওয়া হয়েছে"}
                      </Badge>
                    )}
                  </div>

                  <div className="mt-2 text-sm space-y-0.5">
                    <div className="font-semibold">🏪 {o.restaurant_name || "Unknown restaurant"}</div>
                    <div className="text-muted-foreground">📞 Owner: {o.restaurant_phone || "— phone নেই —"}</div>
                    <div className="text-muted-foreground">
                      👤 {o.customer_name || "—"} · ৳{Number(o.total || 0).toFixed(0)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {!wasCalled ? (
                  <Button onClick={() => handleCall(o)} disabled={!o.restaurant_phone} className="gap-1.5" size="sm">
                    <Phone className="w-4 h-4" /> Call দিন
                  </Button>
                ) : (
                  <Button
                    onClick={() => handleRecall(o)}
                    disabled={!o.restaurant_phone}
                    variant="secondary"
                    className="gap-1.5 border border-amber-400"
                    size="sm"
                  >
                    <RotateCcw className="w-4 h-4" /> Recall
                  </Button>
                )}

                <Button onClick={() => handleCompleted(o.id)} variant="outline" size="sm" className="gap-1.5 border-green-500 text-green-700 hover:bg-green-50">
                  <CheckCircle2 className="w-4 h-4" /> Call Completed
                </Button>

                <Button onClick={() => handleSnooze(o.id)} variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                  <Clock className="w-4 h-4" /> ২ মিনিট পর আবার
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {rows.length >= limit && (
        <div className="text-center pt-2">
          <Button variant="outline" onClick={() => setLimit((n) => n + 30)}>
            See More (+৩০)
          </Button>
        </div>
      )}
    </div>
  );
}
