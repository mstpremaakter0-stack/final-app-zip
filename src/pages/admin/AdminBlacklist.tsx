import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ShieldAlert, Trash2, Plus, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { SkeletonList } from "@/components/admin/AdminSkeleton";

interface Row {
  id: string;
  phone: string;
  reason: string | null;
  expires_at: string | null;
  created_at: string;
}

export default function AdminBlacklist() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("customer_blacklist")
      .select("id, phone, reason, blacklisted_by, expires_at, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) toast.error(error.message);
    else setRows((data ?? []) as Row[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!phone.trim()) { toast.error("Phone required"); return; }
    const { data: { user } } = await supabase.auth.getUser();
    const expires_at = expiresInDays
      ? new Date(Date.now() + parseInt(expiresInDays) * 86400000).toISOString()
      : null;
    const { error } = await supabase.from("customer_blacklist").insert({
      phone: phone.trim(),
      reason: reason.trim() || null,
      expires_at,
      blocked_by: user?.id ?? null,
    });
    if (error) toast.error(error.message);
    else {
      await supabase.from("admin_actions").insert({
        admin_user_id: user?.id ?? "",
        action: "blacklist_add",
        target_type: "customer_phone",
        target_id: phone.trim(),
        metadata: { reason: reason.trim() || null, expires_at },
      });
      toast.success("Phone blocked");
      setPhone(""); setReason(""); setExpiresInDays("");
      load();
    }
  };

  const remove = async (id: string, phone: string) => {
    if (!confirm(`Unblock ${phone}?`)) return;
    const { error } = await supabase.from("customer_blacklist").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("admin_actions").insert({
        admin_user_id: user?.id ?? "",
        action: "blacklist_remove",
        target_type: "customer_phone",
        target_id: phone,
        metadata: {},
      });
      toast.success("Unblocked");
      load();
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <ShieldAlert className="w-6 h-6 text-destructive" /> Customer Blacklist
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Phone block koren — ei list-er customer order korte parbe na</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Block a phone number</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid md:grid-cols-3 gap-3">
            <Input placeholder="Phone (01XXXXXXXXX)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Input
              type="number" min="1"
              placeholder="Expires in days (blank = forever)"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
            />
          </div>
          <Button onClick={add} className="gap-2"><Plus className="w-4 h-4" /> Block</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Blocked phones ({rows.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-3"><SkeletonList rows={4} /></div>
          ) : rows.length === 0 ? (
            <AdminEmptyState
              icon={ShieldOff}
              title="কোনো Blocked Phone নেই"
              description="Suspicious activity detect হলে phone number block হবে। এখানে list দেখা যাবে।"
              colorClass="text-red-600"
              bgClass="bg-red-500/10"
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((r) => {
                const expired = r.expires_at && new Date(r.expires_at) < new Date();
                return (
                  <div key={r.id} className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold font-mono">{r.phone}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {r.reason ?? "—"} · added {new Date(r.created_at).toLocaleDateString()}
                        {r.expires_at && (
                          <span className={expired ? "text-success ml-2" : "ml-2"}>
                            · {expired ? "expired" : `expires ${new Date(r.expires_at).toLocaleDateString()}`}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => remove(r.id, r.phone)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
