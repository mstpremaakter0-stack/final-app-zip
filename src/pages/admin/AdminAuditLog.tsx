import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FileText, Search, Trash2, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { SkeletonList } from "@/components/admin/AdminSkeleton";

interface ActionRow {
  id: string;
  created_at: string;
  action: string;
  admin_user_id: string;
  target_type: string | null;
  target_id: string | null;
  metadata: any;
}

export default function AdminAuditLog() {
  const [rows, setRows] = useState<ActionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const load = async () => {
    setLoading(true);
    let q = supabase.from("admin_actions").select("id,action,admin_user_id,target_id,target_type,metadata,created_at").order("created_at", { ascending: false }).limit(200);
    if (actionFilter) q = q.eq("action", actionFilter);
    const { data, error } = await q;
    if (error) toast.error(error.message);
    else setRows((data ?? []) as ActionRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, [actionFilter]);

  const purge = async () => {
    if (!confirm("Delete all audit logs older than 1 year?")) return;
    const { data, error } = await supabase.rpc("purge_old_audit_logs");
    if (error) toast.error(error.message);
    else {
      toast.success(`Purged ${data} old log entries`);
      load();
    }
  };

  const filtered = rows.filter((r) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      r.action.toLowerCase().includes(s) ||
      (r.target_id ?? "").toLowerCase().includes(s) ||
      JSON.stringify(r.metadata ?? {}).toLowerCase().includes(s)
    );
  });

  const uniqueActions = Array.from(new Set(rows.map((r) => r.action)));

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <FileText className="w-6 h-6 text-primary" /> Audit Log
        </h1>
        <Button variant="outline" onClick={purge} className="gap-2">
          <Trash2 className="w-4 h-4" /> Purge &gt;1yr
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Filters</CardTitle></CardHeader>
        <CardContent className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search action / target / metadata…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="bg-background border border-input rounded-md px-3 py-2 text-sm"
          >
            <option value="">All actions</option>
            {uniqueActions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-3"><SkeletonList rows={6} /></div>
          ) : filtered.length === 0 ? (
            <AdminEmptyState
              icon={ClipboardList}
              title="কোনো Log নেই"
              description="Admin actions হলে এখানে audit log দেখা যাবে।"
              colorClass="text-slate-600"
              bgClass="bg-slate-500/10"
            />
          ) : (
            <div className="divide-y divide-border">
              {filtered.map((r) => {
                const isBulkToggle = r.action === "bulk_toggle_notification_category";
                const m = r.metadata ?? {};
                return (
                  <div key={r.id} className="p-3 hover:bg-secondary/50 text-sm">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-mono font-bold text-primary">
                        {isBulkToggle ? "🔀 Bulk Category Toggle" : r.action}
                      </span>
                      <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {r.target_type && <span>{r.target_type}:{r.target_id?.slice(0, 8)} · </span>}
                      admin:{r.admin_user_id.slice(0, 8)}
                    </div>
                    {isBulkToggle && (m.category || typeof m.enabled === "boolean") ? (
                      <div className="mt-2 text-sm">
                        <span className="font-semibold uppercase">{m.category}</span>{" "}
                        category turned{" "}
                        <span className={m.enabled ? "text-green-600 dark:text-green-400 font-bold" : "text-destructive font-bold"}>
                          {m.enabled ? "ON" : "OFF"}
                        </span>
                        {typeof m.provider_count === "number" && (
                          <span className="text-muted-foreground"> · {m.provider_count} providers affected</span>
                        )}
                      </div>
                    ) : r.metadata && Object.keys(r.metadata).length > 0 ? (
                      <pre className="text-xs bg-secondary/50 rounded p-2 mt-2 overflow-x-auto">
                        {JSON.stringify(r.metadata, null, 2)}
                      </pre>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground text-center">Showing latest {filtered.length} of {rows.length} entries · 1 year retention</p>
    </div>
  );
}
