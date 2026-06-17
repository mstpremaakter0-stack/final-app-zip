import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Bell, Plus, Send, Trash2, Edit, Pause, Play } from "lucide-react";
import { toast } from "sonner";

type Campaign = {
  id: string;
  title: string;
  body: string;
  icon_url: string | null;
  target_url: string | null;
  audience: "all" | "restaurant" | "category";
  restaurant_id: string | null;
  category: string | null;
  schedule_type: "once" | "recurring";
  scheduled_at: string | null;
  cron_expr: string | null;
  status: "draft" | "scheduled" | "sending" | "sent" | "cancelled" | "paused";
  last_run_at: string | null;
  sent_count: number;
  fail_count: number;
};

const empty = (): Partial<Campaign> => ({
  title: "",
  body: "",
  icon_url: "",
  target_url: "/online",
  audience: "all",
  schedule_type: "once",
  scheduled_at: new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16),
  cron_expr: "0 12 * * *",
  status: "scheduled",
});

const STATUS_COLOR: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  scheduled: "bg-blue-500 text-white",
  sending: "bg-amber-500 text-white",
  sent: "bg-green-600 text-white",
  cancelled: "bg-destructive text-destructive-foreground",
  paused: "bg-orange-500 text-white",
};

export default function AdminPushNotifications() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Partial<Campaign>>(empty());

  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ["admin-push-campaigns"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("push_campaigns")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as Campaign[];
    },
  });

  const { data: restaurants = [] } = useQuery({
    queryKey: ["admin-restaurants-min"],
    queryFn: async () => {
      const { data } = await supabase.from("restaurants").select("id, name").order("name").limit(500);
      return data || [];
    },
  });

  const save = async () => {
    if (!edit.title || !edit.body) { toast.error("Title ও body লাগবে"); return; }
    const payload: any = {
      ...edit,
      scheduled_at: edit.schedule_type === "once" && edit.scheduled_at ? new Date(edit.scheduled_at).toISOString() : null,
      cron_expr: edit.schedule_type === "recurring" ? edit.cron_expr : null,
      restaurant_id: edit.audience === "restaurant" ? edit.restaurant_id : null,
      category: edit.audience === "category" ? edit.category : null,
    };
    const { error } = edit.id
      ? await (supabase as any).from("push_campaigns").update(payload).eq("id", edit.id)
      : await (supabase as any).from("push_campaigns").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(edit.id ? "আপডেট হয়েছে" : "ক্যাম্পেইন তৈরি হয়েছে");
    setOpen(false); setEdit(empty());
    qc.invalidateQueries({ queryKey: ["admin-push-campaigns"] });
  };

  const del = async (id: string) => {
    if (!confirm("ডিলিট করবেন?")) return;
    await (supabase as any).from("push_campaigns").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-push-campaigns"] });
  };

  const sendNow = async (c: Campaign) => {
    const body: any = {
      title: c.title,
      body: c.body,
      url: c.target_url || "/online",
      icon: c.icon_url || undefined,
    };
    if (c.audience === "restaurant" && c.restaurant_id) body.restaurant_id = c.restaurant_id;
    const { data, error } = await supabase.functions.invoke("send-push-notification", { body });
    if (error) { toast.error(error.message); return; }
    toast.success(`পাঠানো হয়েছে: ${data?.sent || 0} জনের কাছে`);
  };

  const togglePause = async (c: Campaign) => {
    const newStatus = c.status === "paused" ? "scheduled" : "paused";
    await (supabase as any).from("push_campaigns").update({ status: newStatus }).eq("id", c.id);
    qc.invalidateQueries({ queryKey: ["admin-push-campaigns"] });
  };

  const restaurantName = useMemo(() => {
    const m = new Map(restaurants.map((r: any) => [r.id, r.name]));
    return (id?: string | null) => (id ? m.get(id) || "—" : "");
  }, [restaurants]);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-bold">🔔 Push Notifications</h1>
        </div>
        <Button size="sm" onClick={() => { setEdit(empty()); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> নতুন
        </Button>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>}
      {!isLoading && campaigns.length === 0 && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          কোনো ক্যাম্পেইন নেই। "নতুন" বাটনে ক্লিক করে শুরু করুন।
        </Card>
      )}

      <div className="space-y-3">
        {campaigns.map((c) => (
          <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold truncate">{c.title}</h3>
                  <Badge className={STATUS_COLOR[c.status]}>{c.status}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mb-2 line-clamp-2">{c.body}</p>
                <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                  <span>📅 {c.schedule_type === "once"
                    ? (c.scheduled_at ? new Date(c.scheduled_at).toLocaleString("bn-BD") : "—")
                    : `Cron: ${c.cron_expr}`}</span>
                  <span>👥 {c.audience === "all" ? "সবাই" : c.audience === "restaurant" ? restaurantName(c.restaurant_id) : c.category}</span>
                  {c.last_run_at && <span>· Last: {new Date(c.last_run_at).toLocaleString("bn-BD")}</span>}
                  <span>· পাঠানো: {c.sent_count}</span>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="icon" variant="ghost" onClick={() => sendNow(c)} title="এখনই পাঠান"><Send className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => togglePause(c)} title={c.status === "paused" ? "চালু" : "পজ"}>
                  {c.status === "paused" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </Button>
                <Button size="icon" variant="ghost" onClick={() => { setEdit({
                  ...c,
                  scheduled_at: c.scheduled_at ? c.scheduled_at.slice(0, 16) : null,
                } as any); setOpen(true); }}><Edit className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => del(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{edit.id ? "এডিট" : "নতুন"} Push Campaign</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Title</Label>
              <Input value={edit.title || ""} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="🎉 আপনার Favorite Burger আজ ২০% OFF" />
            </div>
            <div>
              <Label>Body</Label>
              <Textarea value={edit.body || ""} onChange={(e) => setEdit({ ...edit, body: e.target.value })} rows={3} placeholder="অর্ডার করুন এখনই" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Icon URL</Label>
                <Input value={edit.icon_url || ""} onChange={(e) => setEdit({ ...edit, icon_url: e.target.value })} placeholder="/icon.png" />
              </div>
              <div>
                <Label>Target URL</Label>
                <Input value={edit.target_url || ""} onChange={(e) => setEdit({ ...edit, target_url: e.target.value })} placeholder="/online" />
              </div>
            </div>

            <div>
              <Label>Audience</Label>
              <Select value={edit.audience} onValueChange={(v: any) => setEdit({ ...edit, audience: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">সবাই</SelectItem>
                  <SelectItem value="restaurant">নির্দিষ্ট রেস্টুরেন্ট</SelectItem>
                  <SelectItem value="category">নির্দিষ্ট ক্যাটাগরি</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {edit.audience === "restaurant" && (
              <div>
                <Label>রেস্টুরেন্ট</Label>
                <Select value={edit.restaurant_id || ""} onValueChange={(v) => setEdit({ ...edit, restaurant_id: v })}>
                  <SelectTrigger><SelectValue placeholder="বেছে নিন" /></SelectTrigger>
                  <SelectContent>
                    {restaurants.map((r: any) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {edit.audience === "category" && (
              <div>
                <Label>ক্যাটাগরি</Label>
                <Input value={edit.category || ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })} placeholder="dessert / fruits / pharmacy" />
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t">
              <Label>Recurring (প্রতিদিন/সপ্তাহে)</Label>
              <Switch
                checked={edit.schedule_type === "recurring"}
                onCheckedChange={(v) => setEdit({ ...edit, schedule_type: v ? "recurring" : "once" })}
              />
            </div>

            {edit.schedule_type === "once" ? (
              <div>
                <Label>কখন পাঠাবে</Label>
                <Input type="datetime-local" value={edit.scheduled_at || ""} onChange={(e) => setEdit({ ...edit, scheduled_at: e.target.value })} />
              </div>
            ) : (
              <div>
                <Label>Cron Expression (UTC)</Label>
                <Input value={edit.cron_expr || ""} onChange={(e) => setEdit({ ...edit, cron_expr: e.target.value })} placeholder="0 12 * * *" />
                <p className="text-[10px] text-muted-foreground mt-1">
                  উদাহরণ: <code>0 12 * * *</code> = প্রতিদিন দুপুর ১২টা UTC · <code>0 9 * * 5</code> = প্রতি শুক্রবার সকাল ৯টা UTC
                </p>
              </div>
            )}

            <div>
              <Label>Status</Label>
              <Select value={edit.status} onValueChange={(v: any) => setEdit({ ...edit, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="scheduled">Scheduled (active)</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>বাতিল</Button>
            <Button onClick={save}>সংরক্ষণ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
