import { useEffect, useRef, useState } from "react";
import { Headphones, Plus, ArrowLeft, Send, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  useOwnerSupportConversations,
  useCreateSupportConversation,
  useSupportMessages,
  useSendSupportMessage,
  useMarkConversationRead,
  type SupportConversation,
} from "@/hooks/useSupportConversations";

const STATUS_COLOR: Record<string, string> = {
  open: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  closed: "bg-muted text-muted-foreground",
};

export const SupportWidget = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"list" | "new" | "thread">("list");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [firstMsg, setFirstMsg] = useState("");
  const [reply, setReply] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: conversations = [] } = useOwnerSupportConversations();
  const { data: messages = [] } = useSupportMessages(activeId);
  const createConv = useCreateSupportConversation();
  const sendMsg = useSendSupportMessage("owner");
  const markRead = useMarkConversationRead("owner");

  const totalUnread = conversations.reduce((s, c) => s + (c.owner_unread_count || 0), 0);

  // Auto-scroll on new messages
  useEffect(() => {
    if (view === "thread" && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, view]);

  // Mark as read when opening thread
  useEffect(() => {
    if (view === "thread" && activeId) {
      const conv = conversations.find(c => c.id === activeId);
      if (conv && conv.owner_unread_count > 0) markRead.mutate(activeId);
    }
  }, [view, activeId, conversations, markRead]);

  const openThread = (id: string) => { setActiveId(id); setView("thread"); };

  const handleCreate = async () => {
    const s = subject.trim(), m = firstMsg.trim();
    if (s.length < 1 || s.length > 200) return toast.error(t('ownerComp.subjectError'));
    if (m.length < 1 || m.length > 5000) return toast.error(t('ownerComp.messageError'));
    try {
      const conv = await createConv.mutateAsync({ subject: s, message: m });
      setSubject(""); setFirstMsg("");
      openThread(conv.id);
      toast.success(t('ownerComp.supportSent'));
    } catch (e: any) {
      toast.error(e?.message || t('ownerComp.sendError'));
    }
  };

  const handleReply = async () => {
    const m = reply.trim();
    if (!activeId || m.length < 1) return;
    if (m.length > 5000) return toast.error(t('ownerComp.messageTooLong'));
    try {
      await sendMsg.mutateAsync({ conversationId: activeId, body: m });
      setReply("");
    } catch (e: any) {
      toast.error(e?.message || t('ownerComp.sendError'));
    }
  };

  const activeConv = activeId ? conversations.find(c => c.id === activeId) : null;

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => { setOpen(true); setView("list"); }}
        className="fixed z-30 bottom-20 right-4 md:bottom-6 md:right-6 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
        aria-label={t('ownerComp.supportTitle')}
        title={t('ownerComp.supportTitle')}
      >
        <Headphones className="w-6 h-6" />
        <span className="absolute -top-1 -left-1 text-[8px] font-extrabold bg-card text-foreground border border-border rounded-full px-1 py-0.5 leading-none">24/7</span>
        {totalUnread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold flex items-center justify-center">
            {totalUnread > 9 ? "9+" : totalUnread}
          </span>
        )}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
          <SheetHeader className="px-4 py-3 border-b border-border">
            <SheetTitle className="flex items-center gap-2">
              {view !== "list" && (
                <button onClick={() => setView("list")} className="p-1 -ml-1 rounded hover:bg-secondary">
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <Headphones className="w-4 h-4 text-primary" />
              {view === "list" && t('ownerComp.supportTitle')}
              {view === "new" && t('ownerComp.newConversation')}
              {view === "thread" && (activeConv?.subject || t('ownerComp.supportTitle'))}
            </SheetTitle>
          </SheetHeader>

          {/* LIST */}
          {view === "list" && (
            <div className="flex-1 overflow-y-auto">
              <div className="p-3">
                <Button onClick={() => setView("new")} className="w-full gap-2">
                  <Plus className="w-4 h-4" /> {t('ownerComp.newConversation')}
                </Button>
              </div>
              {conversations.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-muted-foreground">
                  {t('ownerComp.noConversations')}
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {conversations.map((c) => (
                    <li key={c.id}>
                      <button
                        onClick={() => openThread(c.id)}
                        className="w-full text-left px-4 py-3 hover:bg-secondary/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-sm line-clamp-1">{c.subject}</span>
                          <span className={cn("shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full", STATUS_COLOR[c.status])}>
                            {c.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground">
                          <span>{new Date(c.last_message_at).toLocaleString()}</span>
                          {c.owner_unread_count > 0 && (
                            <span className="bg-destructive text-destructive-foreground rounded-full px-2 py-0.5 text-[10px] font-bold">
                              {c.owner_unread_count} new
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* NEW */}
          {view === "new" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('ownerComp.subjectLabel')}</label>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder={t('ownerComp.subjectPlaceholder')} className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t('ownerComp.messageLabel')}</label>
                <Textarea value={firstMsg} onChange={(e) => setFirstMsg(e.target.value)} maxLength={5000} placeholder={t('ownerComp.messagePlaceholder')} className="mt-1 min-h-[160px]" />
                <div className="text-[10px] text-muted-foreground mt-1 text-right">{firstMsg.length}/5000</div>
              </div>
              <Button onClick={handleCreate} disabled={createConv.isPending} className="w-full gap-2">
                <Send className="w-4 h-4" /> {createConv.isPending ? t('ownerComp.sending') : t('ownerComp.send')}
              </Button>
            </div>
          )}

          {/* THREAD */}
          {view === "thread" && activeConv && (
            <>
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/20">
                {messages.map((m) => {
                  const mine = m.sender_role === "owner";
                  return (
                    <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                      <div className={cn(
                        "max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                        mine ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-card border border-border rounded-bl-sm"
                      )}>
                        <div className="text-[10px] font-bold opacity-70 mb-0.5">
                          {m.sender_name} · {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                        <div className="whitespace-pre-wrap break-words">{m.body}</div>
                      </div>
                    </div>
                  );
                })}
                {messages.length === 0 && (
                  <div className="text-center text-xs text-muted-foreground py-8">{t('ownerComp.noMessages')}</div>
                )}
              </div>
              <div className="border-t border-border p-2 flex items-end gap-2 bg-background">
                <Textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleReply(); } }}
                  placeholder={t('ownerComp.writeMessage')}
                  className="min-h-[44px] max-h-32 resize-none"
                  maxLength={5000}
                />
                <Button onClick={handleReply} disabled={sendMsg.isPending || !reply.trim()} size="icon">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
};
