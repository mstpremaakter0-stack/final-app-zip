import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ShieldCheck, ShieldOff, RefreshCw, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";

const REFRESH_MS = 10_000;

interface Row {
  id: string;
  name: string;
  slug: string | null;
  spin_auto_verify: boolean | null;
  owner_value: boolean | null;
  mismatch: boolean;
}

export default function AutoVerifyAuditCard() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [countdown, setCountdown] = useState(REFRESH_MS / 1000);
  const intervalRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  const load = async () => {
    setLoading(true);
    const [pubRes, ownerRes] = await Promise.all([
      supabase
        .from("restaurants_public")
        .select("id, name, slug, spin_auto_verify")
        .order("name", { ascending: true })
        .limit(100),
      supabase
        .from("restaurants")
        .select("id, spin_auto_verify")
        .limit(500),
    ]);
    if (!pubRes.error && pubRes.data) {
      const ownerMap = new Map<string, boolean | null>();
      (ownerRes.data ?? []).forEach((r: any) => ownerMap.set(r.id, r.spin_auto_verify));
      const merged: Row[] = pubRes.data.map((r: any) => {
        const owner_value = ownerMap.has(r.id) ? ownerMap.get(r.id)! : null;
        const mismatch = owner_value !== null && !!owner_value !== !!r.spin_auto_verify;
        return { ...r, owner_value, mismatch };
      });
      // Sort mismatches first
      merged.sort((a, b) => Number(b.mismatch) - Number(a.mismatch));
      setRows(merged);
      setLastSync(new Date());
    }
    setLoading(false);
    setCountdown(REFRESH_MS / 1000);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (tickRef.current) window.clearInterval(tickRef.current);
    if (!autoRefresh) return;
    intervalRef.current = window.setInterval(() => { load(); }, REFRESH_MS);
    tickRef.current = window.setInterval(() => {
      setCountdown(c => (c <= 1 ? REFRESH_MS / 1000 : c - 1));
    }, 1000);
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      if (tickRef.current) window.clearInterval(tickRef.current);
    };
  }, [autoRefresh]);

  const onCount = rows.filter(r => r.spin_auto_verify).length;
  const offCount = rows.length - onCount;
  const mismatchCount = rows.filter(r => r.mismatch).length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 flex-wrap">
        <div className="min-w-0">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary" />
            Spin Auto-verify · restaurants_public propagation
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Confirms the public view is in sync with owner toggles. No side effects detected when both columns match.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch id="auto-refresh" checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            <Label htmlFor="auto-refresh" className="text-xs cursor-pointer">
              Auto-refresh {autoRefresh && <span className="text-muted-foreground">({countdown}s)</span>}
            </Label>
          </div>
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2 text-xs items-center flex-wrap">
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="w-3 h-3" /> ON · {onCount}
          </Badge>
          <Badge variant="outline" className="gap-1">
            <ShieldOff className="w-3 h-3" /> OFF · {offCount}
          </Badge>
          {mismatchCount > 0 ? (
            <Badge variant="destructive" className="gap-1">
              <AlertTriangle className="w-3 h-3" /> Mismatch · {mismatchCount}
            </Badge>
          ) : (
            <Badge className="gap-1 bg-primary text-primary-foreground hover:bg-primary">
              <CheckCircle2 className="w-3 h-3" /> All in sync
            </Badge>
          )}
          {lastSync && (
            <span className="text-[11px] text-muted-foreground ml-auto">
              Last sync: {lastSync.toLocaleTimeString()}
            </span>
          )}
        </div>
        <div className="rounded-md border divide-y max-h-80 overflow-auto">
          {loading && rows.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">No restaurants found.</div>
          ) : rows.map(r => (
            <div
              key={r.id}
              className={`flex items-center justify-between gap-2 p-2.5 text-sm ${
                r.mismatch ? "bg-destructive/10 border-l-2 border-destructive" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate flex items-center gap-1.5">
                  {r.mismatch && <AlertTriangle className="w-3.5 h-3.5 text-destructive shrink-0" />}
                  {r.name}
                </div>
                <div className="text-[11px] text-muted-foreground truncate">
                  {r.slug ?? r.id.slice(0, 8)}
                  {r.mismatch && (
                    <span className="ml-1 text-destructive">
                      · owner={String(r.owner_value)} ≠ public={String(r.spin_auto_verify)}
                    </span>
                  )}
                </div>
              </div>
              {r.spin_auto_verify ? (
                <Badge className="gap-1"><ShieldCheck className="w-3 h-3" />Verified</Badge>
              ) : (
                <Badge variant="outline" className="gap-1"><ShieldOff className="w-3 h-3" />Manual</Badge>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
