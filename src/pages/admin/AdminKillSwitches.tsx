import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Power, Sparkles, Radio, Heart, Smartphone, Settings2, ChevronDown, PowerOff, Zap, Link2 } from "lucide-react";
import { SkeletonCard } from "@/components/admin/AdminSkeleton";
import { toast } from "sonner";
import { KILL_SWITCH_META, COST_BADGE } from "@/lib/killSwitchMeta";

interface KillSwitch {
  key: string;
  label: string;
  category: string;
  description: string | null;
  enabled: boolean;
  updated_at: string;
}

const categoryMeta: Record<string, { icon: any; title: string; color: string }> = {
  ai: { icon: Sparkles, title: "AI Features (high cost)", color: "text-primary" },
  api: { icon: Radio, title: "External APIs & Cron", color: "text-warning" },
  engagement: { icon: Heart, title: "Engagement & Marketing", color: "text-success" },
  pwa: { icon: Smartphone, title: "PWA / Offline", color: "text-muted-foreground" },
};

export default function AdminKillSwitches() {
  const [rows, setRows] = useState<KillSwitch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from("service_kill_switches")
      .select("key, label, category, enabled, description")
      .order("category")
      .order("label")
      .limit(200);
    if (error) toast.error(error.message);
    else setRows((data ?? []) as KillSwitch[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // Phase 1a: 30s polling, pause when tab hidden
    const interval = 30_000 + Math.floor(Math.random() * 5_000);
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      load();
    }, interval);
    return () => { clearInterval(timer); };
  }, []);

  const toggle = async (k: KillSwitch) => {
    setSaving(k.key);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("service_kill_switches")
      .update({ enabled: !k.enabled, updated_by: user?.id ?? null, updated_at: new Date().toISOString() })
      .eq("key", k.key);
    if (error) toast.error(error.message);
    else {
      toast.success(`${k.label} ${!k.enabled ? "enabled" : "disabled"}`);
      setRows((prev) => prev.map((x) => x.key === k.key ? { ...x, enabled: !x.enabled } : x));
    }
    setSaving(null);
  };

  const grouped = rows.reduce<Record<string, KillSwitch[]>>((acc, r) => {
    (acc[r.category] ??= []).push(r);
    return acc;
  }, {});

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Power className="w-6 h-6 text-destructive" /> Service Kill Switches
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Emergency on/off. Prottek service-er pashe cost tag (FREE / LOW / PAID) ar arrow click korle ON/OFF effect bistarito.
        </p>
        <div className="flex gap-2 mt-3 flex-wrap">
          <Badge variant="outline" className={COST_BADGE.free.className}>FREE — kono cost nei</Badge>
          <Badge variant="outline" className={COST_BADGE.low_cost.className}>LOW COST — rate limit ache</Badge>
          <Badge variant="outline" className={COST_BADGE.paid.className}>PAID 💰 — token/API charge ashe</Badge>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : (
        Object.entries(grouped).map(([cat, items]) => {
          const meta = categoryMeta[cat] ?? { icon: Settings2, title: cat, color: "" };
          const Icon = meta.icon;
          return (
            <Card key={cat}>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Icon className={`w-5 h-5 ${meta.color}`} /> {meta.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border p-0">
                {items.map((k) => {
                  const m = KILL_SWITCH_META[k.key];
                  const isOpen = openKey === k.key;
                  return (
                    <Collapsible key={k.key} open={isOpen} onOpenChange={(o) => setOpenKey(o ? k.key : null)}>
                      <div className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{k.label}</span>
                            {m && (
                              <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${COST_BADGE[m.cost].className}`}>
                                {COST_BADGE[m.cost].label}
                              </Badge>
                            )}
                          </div>
                          {k.description && (
                            <div className="text-xs text-muted-foreground mt-0.5">{k.description}</div>
                          )}
                          {m && (
                            <CollapsibleTrigger className="text-[11px] text-primary mt-1 flex items-center gap-1 hover:underline">
                              <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                              {isOpen ? "Bistarito hide" : "Bistarito dekhun"}
                            </CollapsibleTrigger>
                          )}
                        </div>
                        <Switch
                          checked={k.enabled}
                          onCheckedChange={() => toggle(k)}
                          disabled={saving === k.key}
                        />
                      </div>
                      {m && (
                        <CollapsibleContent>
                          <div className="px-3 pb-3 space-y-2 text-xs bg-muted/30">
                            <div className="flex gap-2">
                              <Zap className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                              <div>
                                <span className="font-semibold">Cost: </span>
                                <span className="text-muted-foreground">{m.costDetail}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <PowerOff className="w-3.5 h-3.5 text-destructive shrink-0 mt-0.5" />
                              <div>
                                <span className="font-semibold">OFF korle: </span>
                                <span className="text-muted-foreground">{m.whenOff}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Power className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                              <div>
                                <span className="font-semibold">ON korle: </span>
                                <span className="text-muted-foreground">{m.whenOn}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Link2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                              <div>
                                <span className="font-semibold">Affected: </span>
                                <span className="text-muted-foreground">{m.affectedFeatures.join(" • ")}</span>
                              </div>
                            </div>
                          </div>
                        </CollapsibleContent>
                      )}
                    </Collapsible>
                  );
                })}
              </CardContent>
            </Card>
          );
        })
      )}

      <p className="text-xs text-muted-foreground text-center">
        Toggle changes apply within a few seconds via realtime sync. All changes audit-logged.
      </p>
    </div>
  );
}
