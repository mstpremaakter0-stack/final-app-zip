import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Download, Database, Trash2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

const toCSV = (rows: any[]): string => {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: any) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join("\n");
};

const download = (csv: string, name: string) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

const exports = [
  { key: "orders", label: "Orders (last 5000)", table: "orders" as const, limit: 5000, deletable: true },
  { key: "restaurants", label: "Restaurants", table: "restaurants" as const, limit: 10000, deletable: false },
  { key: "customer_profiles", label: "Customer Profiles", table: "customer_profiles" as const, limit: 10000, deletable: true },
  { key: "credit_transactions", label: "Credit Transactions", table: "credit_transactions" as const, limit: 10000, deletable: true },
  { key: "admin_actions", label: "Admin Actions (audit)", table: "admin_actions" as const, limit: 10000, deletable: true },
  { key: "customer_reviews", label: "Customer Reviews", table: "customer_reviews" as const, limit: 10000, deletable: true },
];

type ExportCfg = typeof exports[number];

export default function AdminExport() {
  const [busy, setBusy] = useState<string | null>(null);
  const [downloadedFor, setDownloadedFor] = useState<Set<string>>(new Set());
  const [purgeTarget, setPurgeTarget] = useState<ExportCfg | null>(null);
  const [password, setPassword] = useState("");
  const [purging, setPurging] = useState(false);

  const run = async (cfg: ExportCfg) => {
    setBusy(cfg.key);
    try {
      const { data, error } = await supabase.from(cfg.table).select("*").limit(cfg.limit);
      if (error) throw error;
      const rows = (data ?? []) as any[];
      if (rows.length === 0) { toast.info("No data to export"); return; }
      download(toCSV(rows), cfg.key);
      setDownloadedFor((prev) => new Set(prev).add(cfg.key));
      toast.success(`Exported ${rows.length} rows. Ekhon delete button enabled.`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const confirmPurge = async () => {
    if (!purgeTarget) return;
    if (!password.trim()) {
      toast.error("Password din");
      return;
    }
    setPurging(true);
    try {
      const { data, error } = await supabase.functions.invoke("admin-purge-table", {
        body: { table: purgeTarget.table, password },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success(`${purgeTarget.label}: ${(data as any).deleted_count ?? 0} rows backend theke delete hoyeche. Storage free.`);
      setDownloadedFor((prev) => {
        const next = new Set(prev);
        next.delete(purgeTarget.key);
        return next;
      });
      setPurgeTarget(null);
      setPassword("");
    } catch (e: any) {
      toast.error(e.message || "Delete failed");
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl mx-auto">
      <h1 className="text-2xl font-extrabold flex items-center gap-2">
        <Database className="w-6 h-6 text-primary" /> Export Data
      </h1>
      <p className="text-sm text-muted-foreground">
        Step 1: CSV download koren (backup). Step 2: Download howar pore "Delete" button enable hobe — backend theke permanent delete hobe ar storage free hobe.
      </p>

      <Card>
        <CardHeader><CardTitle className="text-base">Available exports</CardTitle></CardHeader>
        <CardContent className="grid gap-2">
          {exports.map((cfg) => {
            const downloaded = downloadedFor.has(cfg.key);
            return (
              <div key={cfg.key} className="flex items-center justify-between p-3 rounded-lg border border-border gap-2">
                <div className="text-sm font-medium min-w-0 flex-1">{cfg.label}</div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm" variant="outline"
                    onClick={() => run(cfg)}
                    disabled={busy !== null || purging}
                    className="gap-2"
                  >
                    <Download className="w-4 h-4" />
                    {busy === cfg.key ? "Exporting…" : "CSV"}
                  </Button>
                  {cfg.deletable && (
                    <Button
                      size="sm" variant="destructive"
                      onClick={() => setPurgeTarget(cfg)}
                      disabled={!downloaded || busy !== null || purging}
                      className="gap-2"
                      title={downloaded ? "Backend theke purge koro" : "Age CSV download koren"}
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <AlertDialog open={!!purgeTarget} onOpenChange={(o) => { if (!o) { setPurgeTarget(null); setPassword(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-destructive" />
              Backend theke permanent delete?
            </AlertDialogTitle>
            <AlertDialogDescription>
              <strong className="text-destructive">{purgeTarget?.label}</strong> table-er <strong>SOB row</strong> Supabase database theke mucha jabe.
              Ei kaj reverse kora jabe na. Confirm korte super admin password den.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="purge-pwd">Super Admin Password</Label>
            <Input
              id="purge-pwd"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Apnar login password"
              autoComplete="current-password"
              maxLength={200}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={purging}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); confirmPurge(); }}
              disabled={purging || !password.trim()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {purging ? "Deleting…" : "Permanent Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
