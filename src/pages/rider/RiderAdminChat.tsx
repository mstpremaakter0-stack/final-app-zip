import { useEffect, useRef, useState } from 'react';
import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Send, Shield } from 'lucide-react';
import { toast } from 'sonner';

type Msg = {
  id: string; rider_id: string; sender_role: 'admin' | 'rider';
  body: string; created_at: string;
};

export default function RiderAdminChat() {
  const { rider } = useRiderCtx();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: ['rider-admin-msgs', rider.id],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data } = await (supabase as any).from('admin_rider_messages')
        .select('id,rider_id,sender_role,body,created_at').eq('rider_id', rider.id)
        .order('created_at', { ascending: true });
      return (data || []) as Msg[];
    },
  });

  useEffect(() => {
    const ch = supabase.channel(`rider-arm-${rider.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_rider_messages', filter: `rider_id=eq.${rider.id}` },
        () => qc.invalidateQueries({ queryKey: ['rider-admin-msgs', rider.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [rider.id, qc]);

  useEffect(() => {
    (supabase as any).from('admin_rider_messages').update({ read_by_rider: true })
      .eq('rider_id', rider.id).eq('read_by_rider', false).then(() => {});
  }, [rider.id, messages.length]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length]);

  const send = async () => {
    if (!text.trim()) return;
    const body = text.trim();
    setText('');
    const { error } = await (supabase as any).from('admin_rider_messages').insert({
      rider_id: rider.id, sender_role: 'rider', sender_user_id: rider.user_id, body,
    });
    if (error) { toast.error(error.message); setText(body); }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)]">
      <div className="px-4 py-3 border-b bg-background flex items-center gap-2">
        <Shield className="w-5 h-5 text-[#D6246E]" />
        <div>
          <p className="font-bold text-sm">Admin Support</p>
          <p className="text-[11px] text-muted-foreground">কোনো সমস্যা থাকলে message করুন</p>
        </div>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/10">
        {messages.length === 0 && (
          <p className="text-center text-xs text-muted-foreground py-8">কোনো message নেই</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender_role === 'rider' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm ${
              m.sender_role === 'rider' ? 'bg-[#D6246E] text-white rounded-br-sm' : 'bg-white border rounded-bl-sm'
            }`}>
              {m.body}
              <div className={`text-[9px] mt-1 opacity-70 ${m.sender_role === 'rider' ? 'text-white' : 'text-muted-foreground'}`}>
                {new Date(m.created_at).toLocaleString('bn-BD', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="border-t p-3 bg-background flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Admin-কে message লিখুন..."
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <Button onClick={send} disabled={!text.trim()} className="bg-[#D6246E] hover:bg-[#a01854]">
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
