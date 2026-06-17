import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Database, Download, Loader2, History, ChevronLeft, ChevronRight, AlertCircle, X, FileDown } from "lucide-react";
import { toast } from "sonner";

const PAGE_SIZE = 50;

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

const TABLES: { key: any; label: string; description: string }[] = [
  { key: "orders", label: "Orders", description: "All customer orders + items" },
  { key: "restaurants", label: "Restaurants", description: "Restaurant master records" },
  { key: "menu_items", label: "Menu Items", description: "All restaurant menus" },
  { key: "customer_profiles", label: "Customer Profiles", description: "Device-tracked customer info" },
  { key: "customer_wallets", label: "Loyalty Wallets", description: "Points balance per phone" },
  { key: "credit_transactions", label: "Credit Transactions", description: "Restaurant credit purchases/usage" },
  { key: "admin_actions", label: "Admin Audit Log", description: "All admin actions taken" },
  { key: "customer_reviews", label: "Customer Reviews", description: "Order ratings + comments" },
  { key: "reservations", label: "Reservations", description: "Table booking records" },
  { key: "pos_sales", label: "POS Sales", description: "Manual POS transactions" },
];

type Snapshot = {
  id: string;
  table_name: string;
  row_count: number;
  file_size_bytes: number | null;
  created_at: string;
};

export default function AdminBackups() {
  const [busy, setBusy] = useState<string | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  // Pagination preview state
  const [activeTable, setActiveTable] = useState<string | null>(null);
  const [activeLabel, setActiveLabel] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageRows, setPageRows] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const { data, error } = await supabase.from("backup_snapshots").select("*").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      setHistory((data ?? []) as Snapshot[]);
    } catch (e: any) {
      toast.error("Backup history load failed: " + e.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => { loadHistory(); }, []);

  const fetchPage = async (table: string, pageNum: number) => {
    setFetching(true);
    setFetchError(null);
    try {
      const from = (pageNum - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error, count } = await supabase
        .from(table as any)
        .select("*", { count: "exact", head: false })
        .range(from, to);
      if (error) throw error;
      setPageRows((data ?? []) as any[]);
      setTotalCount(count ?? null);
      setPage(pageNum);
    } catch (e: any) {
      setFetchError(e.message || "Failed to load data");
      toast.error("Data load failed: " + e.message);
    } finally {
      setFetching(false);
    }
  };

  const openPreview = (table: string, label: string) => {
    setActiveTable(table);
    setActiveLabel(label);
    setPage(1);
    setPageRows([]);
    setTotalCount(null);
    setFetchError(null);
    fetchPage(table, 1);
  };

  const closePreview = () => {
    setActiveTable(null);
    setActiveLabel("");
    setPage(1);
    setPageRows([]);
    setTotalCount(null);
    setFetchError(null);
  };

  const goToPage = (newPage: number) => {
    if (!activeTable || newPage < 1) return;
    const totalPages = totalCount ? Math.ceil(totalCount / PAGE_SIZE) : 1;
    if (newPage > totalPages) return;
    fetchPage(activeTable, newPage);
  };

  const downloadRows = (rows: any[], suffix: string) => {
    if (rows.length === 0) {
      toast.info("No data to download");
      return;
    }
    const csv = toCSV(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup_${activeTable}_${suffix}_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCurrentPage = () => {
    downloadRows(pageRows, `page${page}`);
  };

  const downloadAll = async () => {
    if (!activeTable) return;
    setDownloadingAll(true);
    setBusy(activeTable);
    try {
      const { count, error: countErr } = await supabase
        .from(activeTable as any)
        .select("*", { count: "exact", head: true });
      if (countErr) throw countErr;
      const total = count ?? 0;
      if (total === 0) {
        toast.info("No data to backup");
        return;
      }

      let allRows: any[] = [];
      const totalPages = Math.ceil(total / PAGE_SIZE);
      for (let p = 1; p <= totalPages; p++) {
        const from = (p - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, error } = await supabase
          .from(activeTable as any)
          .select("*")
          .range(from, to);
        if (error) throw error;
        allRows = allRows.concat((data ?? []) as any[]);
      }

      const csv = toCSV(allRows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `backup_${activeTable}_${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      const userId = (await supabase.auth.getUser()).data.user?.id;
      await supabase.from("backup_snapshots").insert({
        table_name: activeTable,
        row_count: allRows.length,
        file_size_bytes: new Blob([csv]).size,
        created_by: userId,
      });
      await supabase.from("admin_actions").insert({
        admin_user_id: userId ?? "",
        action: "create_backup",
        target_type: "table",
        target_id: activeTable,
        metadata: { row_count: allRows.length },
      });
      toast.success(`${activeLabel}: ${allRows.length} rows backed up`);
      loadHistory();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setDownloadingAll(false);
      setBusy(null);
    }
  };

  const totalPages = totalCount ? Math.ceil(totalCount / PAGE_SIZE) : 0;

  const fmtSize = (b: number | null) => !b ? "—" : b < 1024 ? `${b}B` : b < 1048576 ? `${(b / 1024).toFixed(1)}KB` : `${(b / 1048576).toFixed(2)}MB`;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Database className="w-6 h-6" /> Backups</h1>
        <p className="text-sm text-muted-foreground mt-1">Per-table CSV snapshot download করুন। প্রতিটি backup audit log এ record থাকবে।</p>
      </div>

      <section>
        <h2 className="text-sm font-semibold mb-2 text-muted-foreground uppercase tracking-wide">Available Tables</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {TABLES.map((t) => (
            <Card key={t.key}>
              <CardContent className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm">{t.label}</div>
                  <div className="text-xs text-muted-foreground truncate">{t.description}</div>
                </div>
                <Button size="sm" variant="outline" disabled={busy === t.key || fetching} onClick={() => openPreview(t.key, t.label)}>
                  {busy === t.key || (fetching && activeTable === t.key) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {activeTable && (
        <section className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Database className="w-4 h-4" /> Preview: {activeLabel}
              </CardTitle>
              <Button size="sm" variant="ghost" onClick={closePreview}>
                <X className="w-4 h-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {fetchError ? (
                <div className="flex items-center gap-2 text-sm text-destructive p-3 rounded-lg border border-destructive/20 bg-destructive/10">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fetchError}</span>
                </div>
              ) : fetching ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : pageRows.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">এই পেজে কোনো ডেটা নেই।</p>
              ) : (
                <div className="overflow-auto border rounded-md">
                  <table className="w-full text-sm">
                    <thead className="bg-muted border-b">
                      <tr>
                        {Object.keys(pageRows[0]).map((col) => (
                          <th key={col} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map((row, idx) => (
                        <tr key={idx} className="border-b last:border-0 hover:bg-muted/50">
                          {Object.keys(pageRows[0]).map((col) => (
                            <td key={col} className="px-3 py-2 whitespace-nowrap">
                              {row[col] === null || row[col] === undefined ? (
                                <span className="text-muted-foreground">null</span>
                              ) : typeof row[col] === "object" ? (
                                <span className="text-muted-foreground">{JSON.stringify(row[col]).slice(0, 40)}</span>
                              ) : (
                                <span>{String(row[col]).slice(0, 50)}</span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {!fetching && !fetchError && totalCount !== null && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground">
                    Page <strong>{page}</strong> of <strong>{totalPages}</strong> · {totalCount} total rows · {pageRows.length} shown
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => goToPage(page - 1)} disabled={page <= 1 || fetching}>
                      <ChevronLeft className="w-4 h-4" /> Previous
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => goToPage(page + 1)} disabled={page >= totalPages || fetching}>
                      Next <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              {!fetching && !fetchError && pageRows.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                  <Button size="sm" variant="outline" onClick={downloadCurrentPage}>
                    <FileDown className="w-4 h-4 mr-1" /> Download Page {page}
                  </Button>
                  <Button size="sm" variant="default" onClick={downloadAll} disabled={downloadingAll}>
                    {downloadingAll ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Download className="w-4 h-4 mr-1" />}
                    Download All
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><History className="w-4 h-4" /> Backup History (last 50)</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingHistory ? (
              <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : history.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">এখনো কোনো backup নেওয়া হয়নি।</p>
            ) : (
              <div className="space-y-2">
                {history.map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-sm border-b border-border pb-2 last:border-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="outline" className="font-mono text-xs">{s.table_name}</Badge>
                      <span className="text-muted-foreground text-xs">{s.row_count} rows · {fmtSize(s.file_size_bytes)}</span>
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(s.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
