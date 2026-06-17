import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, Wrench, Coins, Percent, LogOut, ShieldCheck } from "lucide-react";
import { usePlatformSettings, useUpdatePlatformSettings } from "@/hooks/usePlatformSettings";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const AdminControls = () => {
  const { data: settings, isLoading } = usePlatformSettings();
  const update = useUpdatePlatformSettings();

  const [maintenance, setMaintenance] = useState(false);
  const [message, setMessage] = useState("");
  const [symbol, setSymbol] = useState("৳");
  const [code, setCode] = useState("BDT");
  const [tax, setTax] = useState<string>("0");

  useEffect(() => {
    if (!settings) return;
    setMaintenance(settings.maintenance_mode);
    setMessage(settings.maintenance_message ?? "");
    setSymbol(settings.currency_symbol);
    setCode(settings.currency_code);
    setTax(String(settings.tax_percent));
  }, [settings]);

  const { data: auditLog } = useQuery({
    queryKey: ["admin-audit-log"],
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_actions")
        .select("id, action, metadata, created_at, admin_user_id")
        .order("created_at", { ascending: false })
        .limit(30);
      return data ?? [];
    },
  });

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  const onForceLogout = () => {
    if (!confirm("Sob owner/staff session log-out hoye jabe. Sure?")) return;
    update.mutate({ force_logout_at: new Date().toISOString() });
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-bold">Admin Controls</h1>
      </div>

      {/* Maintenance Mode */}
      <Card className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wrench className="w-5 h-5 text-primary mt-0.5" />
            <div>
              <h2 className="font-bold">Maintenance Mode</h2>
              <p className="text-xs text-muted-foreground">
                ON korle owner & customer kichu dekhbe na — shudhu super_admin access pabe.
              </p>
            </div>
          </div>
          <Switch
            checked={maintenance}
            onCheckedChange={(v) => {
              setMaintenance(v);
              update.mutate({ maintenance_mode: v });
            }}
          />
        </div>
        <div>
          <Label htmlFor="msg">Message shown to users</Label>
          <Textarea
            id="msg"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onBlur={() => {
              if (message !== (settings?.maintenance_message ?? "")) {
                update.mutate({ maintenance_message: message });
              }
            }}
            rows={3}
            className="mt-1"
          />
        </div>
      </Card>

      {/* Currency + Tax */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-3">
          <Coins className="w-5 h-5 text-primary" />
          <div>
            <h2 className="font-bold">Currency & Tax</h2>
            <p className="text-xs text-muted-foreground">Global default — restaurants inherit this.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="sym">Currency Symbol</Label>
            <Input id="sym" value={symbol} onChange={(e) => setSymbol(e.target.value)} maxLength={4} />
          </div>
          <div>
            <Label htmlFor="code">Currency Code</Label>
            <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={3} />
          </div>
          <div>
            <Label htmlFor="tax"><Percent className="w-3 h-3 inline mr-1" />Tax/VAT %</Label>
            <Input id="tax" type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
          </div>
        </div>
        <Button
          onClick={() =>
            update.mutate({
              currency_symbol: symbol,
              currency_code: code,
              tax_percent: Number(tax) || 0,
            })
          }
          disabled={update.isPending}
        >
          Save Currency & Tax
        </Button>
      </Card>

      {/* Force logout */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-3">
          <LogOut className="w-5 h-5 text-destructive" />
          <div>
            <h2 className="font-bold">Force Logout All Users</h2>
            <p className="text-xs text-muted-foreground">
              Security incident hole sob owner/staff session invalidate kore dao.
            </p>
          </div>
        </div>
        <Button variant="destructive" onClick={onForceLogout} disabled={update.isPending}>
          Force logout everyone
        </Button>
        {settings?.force_logout_at && (
          <p className="text-xs text-muted-foreground">
            Last triggered: {new Date(settings.force_logout_at).toLocaleString()}
          </p>
        )}
      </Card>

      {/* Audit log */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Recent Admin Actions (Audit Log)</h2>
        <div className="max-h-80 overflow-y-auto divide-y divide-border text-sm">
          {(auditLog ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground py-4">No admin actions yet.</p>
          )}
          {auditLog?.map((row: any) => (
            <div key={row.id} className="py-2">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{row.action}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleString()}
                </span>
              </div>
              {row.metadata && (
                <pre className="text-[11px] text-muted-foreground mt-1 overflow-x-auto">
                  {JSON.stringify(row.metadata, null, 2)}
                </pre>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default AdminControls;
