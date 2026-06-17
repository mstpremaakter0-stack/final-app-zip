import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { MessageCircle, Store, Phone, X } from 'lucide-react';
import OrderChat from '@/components/shared/OrderChat';

interface Props {
  onlineOrderId: string;
  restaurantId: string;
  senderName: string;
}

export default function RiderInboxButton({ onlineOrderId, restaurantId, senderName }: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const key = ['order-messages', onlineOrderId];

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
    refetchInterval: 30_000,
  });

  // Unread count (messages not from rider and not yet read by rider)
  const unread = (messages as any[]).filter(
    (m) => m.sender_role !== 'rider' && !m.read_by_rider
  );
  const unreadCount = unread.length;

  // Realtime + single sound on new incoming message
  useEffect(() => {
    // Seed seen ids on first load to avoid playing sound for old messages
    if (!initializedRef.current && messages.length >= 0) {
      (messages as any[]).forEach((m) => seenIdsRef.current.add(m.id));
      initializedRef.current = true;
    } else {
      const incoming = (messages as any[]).filter(
        (m) => m.sender_role !== 'rider' && !seenIdsRef.current.has(m.id)
      );
      if (incoming.length > 0) {
        playPing();
        incoming.forEach((m) => seenIdsRef.current.add(m.id));
      }
    }
  }, [messages]);

  useEffect(() => {
    const ch = supabase
      .channel(`rider_inbox_${onlineOrderId}_${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `online_order_id=eq.${onlineOrderId}` },
        () => qc.invalidateQueries({ queryKey: key })
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [onlineOrderId, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  const playPing = () => {
    try {
      const Ctor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
      setTimeout(() => ctx.close().catch(() => {}), 600);
    } catch { /* ignore */ }
  };

  const hasUnread = unreadCount > 0;

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className={`w-full font-bold ${hasUnread ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse' : 'bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700'}`}
        size="lg"
      >
        <MessageCircle className={`w-5 h-5 mr-2 ${hasUnread ? 'text-white' : 'text-pink-400'}`} />
        ইনবক্স
        {hasUnread && (
          <span className="ml-2 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-red-600 text-xs font-bold">
            {unreadCount}
          </span>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-zinc-950 text-white border-zinc-800 max-w-full w-screen h-[100dvh] sm:h-[100dvh] sm:max-w-full p-0 flex flex-col gap-0 rounded-none sm:rounded-none">
          <DialogHeader className="px-4 py-3 border-b border-zinc-800 flex-row items-center justify-between space-y-0">
            <DialogTitle className="text-white text-base">💬 ইনবক্স</DialogTitle>
            <button onClick={() => setOpen(false)} className="text-zinc-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </DialogHeader>
          <div className="flex-1 overflow-hidden p-3">
            <Tabs defaultValue="owner" className="h-full flex flex-col">
              <TabsList className="grid grid-cols-2 w-full bg-zinc-800 shrink-0">
                <TabsTrigger value="owner" className="data-[state=active]:bg-pink-600 data-[state=active]:text-white">
                  <Store className="w-3.5 h-3.5 mr-1" /> রেস্তোরাঁ
                </TabsTrigger>
                <TabsTrigger value="customer" className="data-[state=active]:bg-pink-600 data-[state=active]:text-white">
                  <Phone className="w-3.5 h-3.5 mr-1" /> কাস্টমার
                </TabsTrigger>
              </TabsList>
              <TabsContent value="owner" className="mt-2 flex-1 min-h-0 overflow-hidden data-[state=active]:flex flex-col">
                <OrderChat
                  onlineOrderId={onlineOrderId}
                  restaurantId={restaurantId}
                  role="rider"
                  counterpart="owner"
                  senderName={senderName}
                />
              </TabsContent>
              <TabsContent value="customer" className="mt-2 flex-1 min-h-0 overflow-hidden data-[state=active]:flex flex-col">
                <OrderChat
                  onlineOrderId={onlineOrderId}
                  restaurantId={restaurantId}
                  role="rider"
                  counterpart="customer"
                  senderName={senderName}
                />
              </TabsContent>

            </Tabs>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
