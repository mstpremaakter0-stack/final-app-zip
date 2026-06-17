import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MessageSquare, Bell, Loader2, Save, Zap, Check, X, CircleDot } from "lucide-react";
import { toast } from "sonner";

type Provider = {
  id: string;
  provider_key: string;
  category: string;
  enabled: boolean;
  api_key: string | null;
  api_secret: string | null;
  sender_id: string | null;
  from_number: string | null;
  account_sid: string | null;
  vapid_public_key: string | null;
  vapid_private_key: string | null;
  fcm_server_key: string | null;
  fcm_project_id: string | null;
  notes: string | null;
  last_tested_at: string | null;
  last_test_result: { ok: boolean; message: string } | null;
};

const META: Record<string, { name: string; cost: string; fields: { key: keyof Provider; label: string; type?: "password" | "textarea" }[]; help: string }> = {
  twilio: {
    name: "Twilio (Global SMS + WhatsApp)",
    cost: "PAID 💰",
    fields: [
      { key: "account_sid", label: "Account SID" },
      { key: "api_key", label: "Auth Token", type: "password" },
      { key: "from_number", label: "From Number (+1234...)" },
    ],
    help: "International SMS + WhatsApp Business API. Per-message billing in USD.",
  },
  bulksms_bd: {
    name: "BulkSMS BD (Local Bangladesh)",
    cost: "LOW COST",
    fields: [
      { key: "api_key", label: "API Key", type: "password" },
      { key: "sender_id", label: "Sender ID (Mask)" },
    ],
    help: "Bangladesh local SMS gateway. Cheaper for BD numbers, no WhatsApp.",
  },
  web_push: {
    name: "Web Push (Browser PWA)",
    cost: "FREE",
    fields: [
      { key: "vapid_public_key", label: "VAPID Public Key" },
      { key: "vapid_private_key", label: "VAPID Private Key", type: "password" },
    ],
    help: "Browser-based push notifications for PWA. Generate VAPID keys via web-push CLI.",
  },
  fcm: {
    name: "FCM (Firebase — Mobile + Web)",
    cost: "FREE (limit-based)",
    fields: [
      { key: "fcm_project_id", label: "Firebase Project ID" },
      { key: "fcm_server_key", label: "Server Key (Legacy) / Service Account JSON", type: "textarea" },
    ],
    help: "Firebase Cloud Messaging — works for Android, iOS, and Web push.",
  },
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function AdminNotificationProviders() {
  const [items, setItems] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState<string | null>(null);
  const [confirmCategory, setConfirmCategory] = useState<"sms" | "push" | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("notification_provider_settings").select("*").order("category").order("provider_key").limit(100);
    if (error) toast.error(error.message);
    else setItems((data ?? []) as unknown as Provider[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const update = (key: string, patch: Partial<Provider>) => {
    setItems((prev) => prev.map((p) => (p.provider_key === key ? { ...p, ...patch } : p)));
  };

  const save = async (p: Provider) => {
    setSavingKey(p.provider_key);
    try {
      const { error } = await supabase
        .from("notification_provider_settings")
        .update({
          enabled: p.enabled,
          api_key: p.api_key,
          api_secret: p.api_secret,
          sender_id: p.sender_id,
          from_number: p.from_number,
          account_sid: p.account_sid,
          vapid_public_key: p.vapid_public_key,
          vapid_private_key: p.vapid_private_key,
          fcm_server_key: p.fcm_server_key,
          fcm_project_id: p.fcm_project_id,
          notes: p.notes,
        })
        .eq("provider_key", p.provider_key);
      if (error) throw error;
      await supabase.from("admin_actions").insert({
        admin_user_id: (await supabase.auth.getUser()).data.user?.id ?? "",
        action: "update_notification_provider",
        target_type: "provider",
        target_id: p.provider_key,
        metadata: { enabled: p.enabled },
      });
      toast.success(`${META[p.provider_key]?.name ?? p.provider_key} saved`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingKey(null);
    }
  };

  const groups = { sms: items.filter((i) => i.category === "sms"), push: items.filter((i) => i.category === "push") };

  const performToggleCategory = async (category: "sms" | "push", enabled: boolean) => {
    setBulkSaving(category);
    try {
      const { error } = await supabase
        .from("notification_provider_settings")
        .update({ enabled })
        .eq("category", category);
      if (error) throw error;
      setItems((prev) => prev.map((p) => (p.category === category ? { ...p, enabled } : p)));
      await supabase.from("admin_actions").insert({
        admin_user_id: (await supabase.auth.getUser()).data.user?.id ?? "",
        action: "bulk_toggle_notification_category",
        target_type: "category",
        target_id: category,
        metadata: { category, enabled, provider_count: groups[category].length },
      });
      toast.success(`${category.toUpperCase()} ${enabled ? "ON" : "OFF"}`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBulkSaving(null);
    }
  };

  const toggleCategory = (category: "sms" | "push", enabled: boolean) => {
    // Confirm only when turning OFF
    if (!enabled && groups[category].some((p) => p.enabled)) {
      setConfirmCategory(category);
      return;
    }
    performToggleCategory(category, enabled);
  };

  const categoryStatus = (cat: "sms" | "push"): { state: "all" | "none" | "mixed"; onCount: number; total: number } => {
    const list = groups[cat];
    const onCount = list.filter((p) => p.enabled).length;
    if (list.length === 0) return { state: "none", onCount: 0, total: 0 };
    if (onCount === list.length) return { state: "all", onCount, total: list.length };
    if (onCount === 0) return { state: "none", onCount, total: list.length };
    return { state: "mixed", onCount, total: list.length };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const renderCategoryBadge = (cat: "sms" | "push") => {
    const s = categoryStatus(cat);
    if (s.state === "all") {
      return (
        <Badge className="bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30 gap-1" variant="outline">
          <Check className="w-3 h-3" /> All ON ({s.total})
        </Badge>
      );
    }
    if (s.state === "mixed") {
      return (
        <Badge className="bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/30 gap-1" variant="outline">
          <CircleDot className="w-3 h-3" /> Mixed ({s.onCount}/{s.total} ON)
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="gap-1 text-muted-foreground">
        <X className="w-3 h-3" /> {s.total === 0 ? "None" : `All OFF (${s.total})`}
      </Badge>
    );
  };

  return (
    <TooltipProvider>
      <div className="p-4 md:p-6 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><MessageSquare className="w-6 h-6" /> Notification Providers</h1>
          <p className="text-sm text-muted-foreground mt-1">SMS, WhatsApp, এবং Push notification providers configure করুন। Owner রা owner panel থেকে কোন provider use করবে select করতে পারবে।</p>
        </div>

        <section>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-lg font-semibold flex items-center gap-2"><MessageSquare className="w-4 h-4" /> SMS / WhatsApp</h2>
            <div className="flex items-center gap-3">
              {renderCategoryBadge("sms")}
              <Switch
                checked={categoryStatus("sms").state === "all"}
                disabled={bulkSaving === "sms" || groups.sms.length === 0}
                onCheckedChange={(v) => toggleCategory("sms", v)}
              />
            </div>
          </div>
          <div className="space-y-4">
            {groups.sms.map((p) => {
              const catOff = categoryStatus("sms").state === "none";
              return (
                <ProviderCard
                  key={p.id}
                  p={p}
                  meta={META[p.provider_key]}
                  categoryDisabled={catOff}
                  onChange={(patch) => update(p.provider_key, patch)}
                  onSave={() => save(p)}
                  onTested={(result) => update(p.provider_key, { last_tested_at: new Date().toISOString(), last_test_result: result })}
                  saving={savingKey === p.provider_key}
                />
              );
            })}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h2 className="text-lg font-semibold flex items-center gap-2"><Bell className="w-4 h-4" /> Push Notifications</h2>
            <div className="flex items-center gap-3">
              {renderCategoryBadge("push")}
              <Switch
                checked={categoryStatus("push").state === "all"}
                disabled={bulkSaving === "push" || groups.push.length === 0}
                onCheckedChange={(v) => toggleCategory("push", v)}
              />
            </div>
          </div>
          <div className="space-y-4">
            {groups.push.map((p) => {
              const catOff = categoryStatus("push").state === "none";
              return (
                <ProviderCard
                  key={p.id}
                  p={p}
                  meta={META[p.provider_key]}
                  categoryDisabled={catOff}
                  onChange={(patch) => update(p.provider_key, patch)}
                  onSave={() => save(p)}
                  onTested={(result) => update(p.provider_key, { last_tested_at: new Date().toISOString(), last_test_result: result })}
                  saving={savingKey === p.provider_key}
                />
              );
            })}
          </div>
        </section>

        <AlertDialog open={confirmCategory !== null} onOpenChange={(open) => !open && setConfirmCategory(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Turn OFF all {confirmCategory?.toUpperCase()} providers?</AlertDialogTitle>
              <AlertDialogDescription>
                This will disable all {confirmCategory && groups[confirmCategory].length} providers in this category.
                Any active campaigns or notifications using these may stop working immediately.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (confirmCategory) performToggleCategory(confirmCategory, false);
                  setConfirmCategory(null);
                }}
                className="bg-destructive hover:bg-destructive/90"
              >
                Yes, turn OFF
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}

function ProviderCard({ p, meta, categoryDisabled, onChange, onSave, onTested, saving }: {
  p: Provider;
  meta?: typeof META[string];
  categoryDisabled: boolean;
  onChange: (patch: Partial<Provider>) => void;
  onSave: () => void;
  onTested: (result: { ok: boolean; message: string }) => void;
  saving: boolean;
}) {
  const [testing, setTesting] = useState(false);

  if (!meta) return null;

  const handleTest = async () => {
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("test-notification-provider", {
        body: { provider_key: p.provider_key },
      });
      if (error) throw error;
      const result = { ok: !!data?.ok, message: data?.message || data?.error || "Test failed" };
      onTested(result);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    } catch (e: any) {
      const msg = e.message || "Test failed";
      onTested({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  };

  const renderTestStatus = () => {
    if (!p.last_tested_at) {
      return <Badge variant="outline" className="text-xs text-muted-foreground">Never tested</Badge>;
    }
    const ok = p.last_test_result?.ok;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className={`text-xs gap-1 cursor-help ${ok
              ? "bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/30"
              : "bg-destructive/10 text-destructive border-destructive/30"}`}
          >
            {ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
            Tested {timeAgo(p.last_tested_at)}
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <p className="text-xs">{p.last_test_result?.message || "No details"}</p>
        </TooltipContent>
      </Tooltip>
    );
  };

  const switchEl = (
    <Switch
      checked={p.enabled}
      disabled={categoryDisabled}
      onCheckedChange={(v) => onChange({ enabled: v })}
    />
  );

  return (
    <Card className={categoryDisabled ? "opacity-60" : ""}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="text-base flex items-center gap-2 flex-wrap">
              {meta.name}
              <Badge variant={meta.cost === "FREE" ? "secondary" : "outline"} className="text-xs">{meta.cost}</Badge>
              {p.enabled && !categoryDisabled && <Badge className="text-xs">ON</Badge>}
              {renderTestStatus()}
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">{meta.help}</p>
          </div>
          {categoryDisabled ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>{switchEl}</span>
              </TooltipTrigger>
              <TooltipContent>
                <p className="text-xs">Enable category first to configure individual providers</p>
              </TooltipContent>
            </Tooltip>
          ) : switchEl}
        </div>
      </CardHeader>
      {p.enabled && !categoryDisabled && (
        <CardContent className="space-y-3">
          {meta.fields.map((f) => (
            <div key={String(f.key)}>
              <Label className="text-xs">{f.label}</Label>
              {f.type === "textarea" ? (
                <Textarea
                  value={(p[f.key] as string) ?? ""}
                  onChange={(e) => onChange({ [f.key]: e.target.value } as Partial<Provider>)}
                  rows={4}
                  className="font-mono text-xs"
                />
              ) : (
                <Input
                  type={f.type === "password" ? "password" : "text"}
                  value={(p[f.key] as string) ?? ""}
                  onChange={(e) => onChange({ [f.key]: e.target.value } as Partial<Provider>)}
                />
              )}
            </div>
          ))}
          <div>
            <Label className="text-xs">Notes (optional)</Label>
            <Input value={p.notes ?? ""} onChange={(e) => onChange({ notes: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={onSave} disabled={saving} size="sm">
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save
            </Button>
            <Button onClick={handleTest} disabled={testing} size="sm" variant="outline">
              {testing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Test Connection
            </Button>
            {p.provider_key === "web_push" && (
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  if (p.vapid_public_key && p.vapid_private_key) {
                    if (!confirm("VAPID keys already exist. Regenerate? Existing browser subscriptions will stop working.")) return;
                  }
                  try {
                    const force = !!(p.vapid_public_key && p.vapid_private_key);
                    const { data, error } = await supabase.functions.invoke(
                      `generate-vapid-keys${force ? "?force=1" : ""}`,
                      { body: {} },
                    );
                    if (error) throw error;
                    if (data?.public_key) {
                      toast.success(data.generated ? "VAPID keys generated!" : "Loaded existing keys");
                      // Reload from DB so the form shows fresh values.
                      window.location.reload();
                    } else {
                      toast.error(data?.error || "Failed");
                    }
                  } catch (e: any) {
                    toast.error(e.message || "Failed");
                  }
                }}
              >
                <Zap className="w-4 h-4 mr-2" />
                {p.vapid_public_key ? "Regenerate VAPID Keys" : "Generate VAPID Keys"}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">Save first, then test.</p>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
