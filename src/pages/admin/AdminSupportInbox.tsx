import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones, Send, Search, Bot, Save } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { SkeletonList } from "@/components/admin/AdminSkeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  useAdminSupportConversations,
  useSupportMessages,
  useSendSupportMessage,
  useMarkConversationRead,
  useUpdateConversationStatus,
} from "@/hooks/useSupportConversations";

const STATUS_COLOR: Record<string, string> = {
  open: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  closed: "bg-muted text-muted-foreground",
};

const FILTERS = ["all", "open", "pending", "closed"] as const;

export default function AdminSupportInbox() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: conversations = [], isLoading } = useAdminSupportConversations(filter);
  const { data: messages = [] } = useSupportMessages(activeId);
  const sendMsg = useSendSupportMessage("admin");
  const markRead = useMarkConversationRead("admin");
  const updateStatus = useUpdateConversationStatus();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(c =>
      c.subject.toLowerCase().includes(q) ||
      c.owner_name.toLowerCase().includes(q) ||
      c.owner_email.toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const active = activeId ? conversations.find(c => c.id === activeId) : null;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, activeId]);

  useEffect(() => {
    if (activeId) {
      const c = conversations.find(x => x.id === activeId);
      if (c && c.admin_unread_count > 0) markRead.mutate(activeId);
    }
  }, [activeId, conversations, markRead]);

  const handleReply = async () => {
    const m = reply.trim();
    if (!activeId || m.length < 1) return;
    if (m.length > 5000) return toast.error("Message too long");
    let lastErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await sendMsg.mutateAsync({ conversationId: activeId, body: m });
        setReply("");
        return;
      } catch (e: any) {
        lastErr = e;
        const em = (e?.message || "").toLowerCase();
        if (!em.includes("failed to fetch") && !em.includes("networkerror") && !em.includes("load failed")) break;
        await new Promise(r => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    const em = (lastErr?.message || "").toLowerCase();
    if (em.includes("failed to fetch") || em.includes("networkerror") || em.includes("load failed")) {
      toast.error("Network blocked — VPN/ad-blocker off করে আবার try করুন।");
    } else {
      toast.error(lastErr?.message || "Failed to send");
    }
  };

  // ---------- Auto-reply settings ----------
  const qc = useQueryClient();
  const { data: autoSettings } = useQuery({
    queryKey: ["support-auto-reply-settings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("support_auto_reply_enabled, support_auto_reply_message")
        .eq("id", 1)
        .maybeSingle();
      if (error) throw error;
      return data as { support_auto_reply_enabled: boolean; support_auto_reply_message: string } | null;
    },
  });
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoMsg, setAutoMsg] = useState("");
  const [savingAuto, setSavingAuto] = useState(false);
  useEffect(() => {
    if (!autoSettings) return;
    setAutoEnabled(!!autoSettings.support_auto_reply_enabled);
    setAutoMsg(autoSettings.support_auto_reply_message || "");
  }, [autoSettings]);

  const saveAutoReply = async () => {
    setSavingAuto(true);
    const { error } = await supabase
      .from("platform_settings")
      .update({
        support_auto_reply_enabled: autoEnabled,
        support_auto_reply_message: autoMsg.trim().slice(0, 1000),
      })
      .eq("id", 1);
    setSavingAuto(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["support-auto-reply-settings"] });
    toast.success("Auto-reply saved");
  };

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center gap-2 mb-4">
        <Headphones className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-extrabold">Support Inbox</h1>
      </div>

      <Card className="p-4 mb-4 border-primary/20 bg-primary/5">
        <div className="flex items-center gap-2 mb-3">
          <Bot className="w-4 h-4 text-primary" />
          <h2 className="font-bold">Auto-reply (first owner message)</h2>
          <div className="ml-auto flex items-center gap-2">
            <Label htmlFor="auto-on" className="text-xs">{autoEnabled ? "On" : "Off"}</Label>
            <Switch id="auto-on" checked={autoEnabled} onCheckedChange={setAutoEnabled} />
          </div>
        </div>
        <Textarea
          value={autoMsg}
          onChange={(e) => setAutoMsg(e.target.value)}
          placeholder="যেমন: ধন্যবাদ! আমরা ২৪ ঘণ্টার মধ্যে reply করব।"
          maxLength={1000}
          className="min-h-[70px] resize-none bg-background"
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-muted-foreground">{autoMsg.length}/1000 — owner-এর প্রথম message এর পরই auto reply যাবে।</span>
          <Button size="sm" onClick={saveAutoReply} disabled={savingAuto}>
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {savingAuto ? "Saving…" : "Save"}
          </Button>
        </div>
      </Card>

      <div className="grid md:grid-cols-[360px_1fr] gap-4 h-[calc(100vh-180px)] min-h-[500px]">
        {/* List */}
        <div className="flex flex-col border border-border rounded-xl overflow-hidden bg-card">
          <div className="p-3 border-b border-border space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject, owner…" className="pl-9 h-9" />
            </div>
            <div className="flex gap-1 overflow-x-auto">
              {FILTERS.map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-colors",
                    filter === f ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="p-3"><SkeletonList rows={4} /></div>
            ) : filtered.length === 0 ? (
              <AdminEmptyState
                icon={Headphones}
                title="কোনো Support Ticket নেই"
                description="Restaurant owner রা support message পাঠালে এখানে দেখা যাবে।"
                colorClass="text-indigo-600"
                bgClass="bg-indigo-500/10"
              />
            ) : (
              <ul className="divide-y divide-border">
                {filtered.map(c => (
                  <li key={c.id}>
                    <button
                      onClick={() => setActiveId(c.id)}
                      className={cn("w-full text-left px-3 py-3 hover:bg-secondary/50 transition-colors",
                        activeId === c.id && "bg-secondary")}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm line-clamp-1">{c.subject}</span>
                        <span className={cn("shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full", STATUS_COLOR[c.status])}>
                          {c.status}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{c.owner_name} · {c.owner_email}</div>
                      <div className="flex items-center justify-between mt-1 text-[11px] text-muted-foreground">
                        <span>{new Date(c.last_message_at).toLocaleString()}</span>
                        {c.admin_unread_count > 0 && (
                          <span className="bg-destructive text-destructive-foreground rounded-full px-2 py-0.5 text-[10px] font-bold">
                            {c.admin_unread_count} new
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Thread */}
        <div className="flex flex-col border border-border rounded-xl overflow-hidden bg-card">
          {!active ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              একটি conversation select করুন
            </div>
          ) : (
            <>
              <div className="p-3 border-b border-border flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{active.subject}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {active.owner_name} · {active.owner_email}
                  </div>
                </div>
                <div className="flex gap-1">
                  {(["open","pending","closed"] as const).map(s => (
                    <button
                      key={s}
                      onClick={() => updateStatus.mutate({ conversationId: active.id, status: s })}
                      className={cn("px-2 py-1 rounded text-[10px] font-bold uppercase",
                        active.status === s ? STATUS_COLOR[s] : "bg-secondary text-muted-foreground hover:text-foreground")}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/20">
                {messages.map(m => {
                  const mine = m.sender_role === "admin";
                  return (
                    <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                      <div className={cn(
                        "max-w-[75%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                        mine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border border-border rounded-bl-sm"
                      )}>
                        <div className="text-[10px] font-bold opacity-70 mb-0.5">
                          {m.sender_name} · {new Date(m.created_at).toLocaleString()}
                        </div>
                        <div className="whitespace-pre-wrap break-words">{m.body}</div>
                      </div>
                    </div>
                  );
                })}
                {messages.length === 0 && (
                  <div className="text-center text-xs text-muted-foreground py-8">No messages.</div>
                )}
              </div>

              <div className="border-t border-border p-2 flex items-end gap-2 bg-background">
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleReply(); } }}
                  placeholder="Reply…"
                  className="min-h-[44px] max-h-40 resize-none"
                  maxLength={5000}
                />
                <Button onClick={handleReply} disabled={sendMsg.isPending || !reply.trim()} size="icon">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
