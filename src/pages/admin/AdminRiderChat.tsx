import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Send, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';

type Rider = { id: string; name: string; phone: string; is_online: boolean };
type Msg = {
  id: string; rider_id: string; sender_role: 'admin' | 'rider';
  body: string; created_at: string; read_by_admin: boolean;
};

export default function AdminRiderChat() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Rider | null>(null);
  const [text, setText] = useState('');
  const [adminId, setAdminId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setAdminId(data.user?.id ?? null));
  }, []);

  const { data: riders = [] } = useQuery({
    queryKey: ['admin-chat-riders'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('riders')
        .select('id, name, phone, is_online')
        .eq('verification_status', 'approved').eq('is_active', true)
        .order('is_online', { ascending: false }).order('name');
      return (data || []) as Rider[];
    },
  });

  const { data: messages = [] } = useQuery({
    queryKey: ['admin-rider-msgs', selected?.id],
    enabled: !!selected,
    queryFn: async () => {
      const { data } = await (supabase as any).from('admin_rider_messages')
        .select('id, rider_id, sender_role, sender_user_id, body, read_by_admin, read_by_rider, created_at').eq('rider_id', selected!.id)
        .order('created_at', { ascending: true });
      return (data || []) as Msg[];
    },
  });

  // realtime
  useEffect(() => {
    if (!selected) return;
    const ch = supabase
      .channel(`arm-${selected.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_rider_messages', filter: `rider_id=eq.${selected.id}` },
        () => qc.invalidateQueries({ queryKey: ['admin-rider-msgs', selected.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [selected, qc]);

  // mark as read
  useEffect(() => {
    if (!selected) return;
    (supabase as any).from('admin_rider_messages').update({ read_by_admin: true })
      .eq('rider_id', selected.id).eq('read_by_admin', false).then(() => {});
  }, [selected, messages.length]);

  // scroll to bottom
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length]);

  const send = async () => {
    if (!text.trim() || !selected || !adminId) return;
    const body = text.trim();
    setText('');
    const { error } = await (supabase as any).from('admin_rider_messages').insert({
      rider_id: selected.id, sender_role: 'admin', sender_user_id: adminId, body,
    });
    if (error) { toast.error(error.message); setText(body); }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex">
      {/* Rider list */}
      <div className="w-72 border-r overflow-y-auto bg-muted/20">
        <div className="p-3 border-b bg-background sticky top-0">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <MessageSquare className="w-4 h-4" /> Riders ({riders.length})
          </h2>
        </div>
        {riders.map((r) => (
          <button key={r.id} onClick={() => setSelected(r)}
            className={`w-full text-left p-3 border-b hover:bg-muted/40 ${selected?.id === r.id ? 'bg-primary/10' : ''}`}>
            <div className="flex items-center justify-between">
              <div className="font-medium text-sm truncate">{r.name}</div>
              <span className={`w-2 h-2 rounded-full ${r.is_online ? 'bg-green-500' : 'bg-zinc-300'}`} />
            </div>
            <div className="text-[11px] text-muted-foreground">{r.phone}</div>
          </button>
        ))}
      </div>

      {/* Conversation */}
      <div className="flex-1 flex flex-col">
        {!selected ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
            একজন rider সিলেক্ট করুন
          </div>
        ) : (
          <>
            <div className="border-b p-3 bg-background">
              <p className="font-bold">{selected.name}</p>
              <p className="text-[11px] text-muted-foreground">{selected.phone} · {selected.is_online ? '🟢 Online' : '⚫ Offline'}</p>
            </div>
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-2 bg-muted/10">
              {messages.length === 0 && (
                <p className="text-center text-xs text-muted-foreground py-8">কোনো message নেই — প্রথম message পাঠান</p>
              )}
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.sender_role === 'admin' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[70%] px-3 py-2 rounded-2xl text-sm ${
                    m.sender_role === 'admin' ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-white border rounded-bl-sm'
                  }`}>
                    {m.body}
                    <div className={`text-[9px] mt-1 opacity-70 ${m.sender_role === 'admin' ? 'text-primary-foreground' : 'text-muted-foreground'}`}>
                      {new Date(m.created_at).toLocaleString('bn-BD', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t p-3 bg-background flex gap-2">
              <Input value={text} onChange={(e) => setText(e.target.value)}
                placeholder="Message লিখুন..."
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <Button onClick={send} disabled={!text.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
