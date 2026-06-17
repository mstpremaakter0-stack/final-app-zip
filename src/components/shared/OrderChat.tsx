import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send } from 'lucide-react';

type Role = 'customer' | 'owner' | 'rider';

interface Props {
  onlineOrderId: string;
  restaurantId: string;
  role: Role;
  /** When set, only show messages exchanged with this counterpart (customer<->owner OR customer<->rider). */
  counterpart?: Role;
  senderName?: string;
  title?: string;
  height?: number;
}

export default function OrderChat({
  onlineOrderId,
  restaurantId,
  role,
  counterpart,
  senderName,
  title,
  height,
}: Props) {
  const qc = useQueryClient();
  const key = ['order-messages', onlineOrderId];
  const [text, setText] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_messages')
        .select('id, online_order_id, restaurant_id, sender_role, sender_name, message, read_by_customer, read_by_owner, read_by_rider, created_at')
        .eq('online_order_id', onlineOrderId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });

  // Realtime
  useEffect(() => {
    const channelName = `order_msgs_${onlineOrderId}_${role}_${counterpart ?? 'all'}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const ch = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `online_order_id=eq.${onlineOrderId}` },
        () => qc.invalidateQueries({ queryKey: key })
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [onlineOrderId, role, counterpart, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto mark-as-read for current role
  useEffect(() => {
    const col = role === 'customer' ? 'read_by_customer' : role === 'owner' ? 'read_by_owner' : 'read_by_rider';
    const unread = (messages as any[]).filter((m) => m.sender_role !== role && !m[col]);
    if (unread.length === 0) return;
    supabase.from('order_messages').update({ [col]: true } as any).in('id', unread.map((m) => m.id)).then(() => {});
  }, [messages, role]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const send = useMutation({
    mutationFn: async (msg: string) => {
      const { error } = await supabase.from('order_messages').insert({
        online_order_id: onlineOrderId,
        restaurant_id: restaurantId,
        sender_role: role,
        sender_name: senderName ?? null,
        message: msg,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => { setText(''); qc.invalidateQueries({ queryKey: key }); },
  });

  const visible = counterpart
    ? (messages as any[]).filter((m) => m.sender_role === role || m.sender_role === counterpart)
    : (messages as any[]);

  const roleColor: Record<Role, string> = {
    customer: 'bg-blue-100 text-blue-900',
    owner: 'bg-primary/15 text-primary',
    rider: 'bg-amber-100 text-amber-900',
  };
  const roleLabel: Record<Role, string> = { customer: 'কাস্টমার', owner: 'রেস্তোরাঁ', rider: 'রাইডার' };

  return (
    <div className="border rounded-lg bg-background overflow-hidden flex flex-col h-full w-full" style={height ? { minHeight: Math.max(height + 60, 300) } : undefined}>
      {title && <div className="px-3 py-2 bg-muted/40 text-xs font-bold shrink-0">{title}</div>}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2">
        {visible.length === 0 && (
          <p className="text-center text-xs text-muted-foreground py-6">এখনো কোনো মেসেজ নেই — হ্যালো বলুন 👋</p>
        )}
        {visible.map((m: any) => {
          const mine = m.sender_role === role;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm ${mine ? 'bg-primary text-primary-foreground' : roleColor[m.sender_role as Role] || 'bg-muted'}`}>
                {!mine && <p className="text-[10px] font-bold opacity-70">{roleLabel[m.sender_role as Role] || m.sender_role}{m.sender_name ? ` · ${m.sender_name}` : ''}</p>}
                <p className="whitespace-pre-wrap break-words">{m.message}</p>
                <p className="text-[9px] opacity-60 mt-0.5 text-right">{new Date(m.created_at).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form
        onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); }}
        className="flex gap-2 p-2 border-t bg-white shrink-0 sticky bottom-0"
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="মেসেজ লিখুন..."
          className="h-9 bg-white text-zinc-900 placeholder:text-zinc-500 border-zinc-300"
        />
        <Button type="submit" size="sm" disabled={!text.trim() || send.isPending} className="bg-pink-600 hover:bg-pink-700 text-white">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
