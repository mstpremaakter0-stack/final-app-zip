import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  restaurantId: string;
  href?: string;
}

/**
 * Elegant chat pill button for the owner dashboard.
 * Sits bottom-right with a soft shadow + subtle unread badge — no ping/pulse.
 */
export default function ChatFloatingButton({ restaurantId, href = '/owner/online' }: Props) {
  const [unread, setUnread] = useState(0);

  const loadUnread = async () => {
    if (!restaurantId) return;
    const { count } = await supabase
      .from('order_messages')
      .select('id', { count: 'exact', head: true })
      .eq('restaurant_id', restaurantId)
      .eq('read_by_owner', false)
      .neq('sender_role', 'owner');
    setUnread(count ?? 0);
  };

  useEffect(() => {
    loadUnread();
    if (!restaurantId) return;
    const ch = supabase
      .channel(`owner_chatfab_${restaurantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_messages', filter: `restaurant_id=eq.${restaurantId}` },
        () => loadUnread(),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId]);

  return (
    <Link
      to={href}
      aria-label="মেসেজ"
      className="fixed z-40 bottom-40 right-4 md:bottom-24 md:right-6 inline-flex items-center gap-2 pl-3 pr-4 h-12 rounded-full bg-background/95 backdrop-blur border border-border shadow-lg hover:shadow-xl hover:bg-background transition-all active:scale-95"
    >
      <span className="relative flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary">
        <MessageSquareText className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center ring-2 ring-background">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </span>
      <span className="text-sm font-semibold text-foreground">চ্যাট</span>
    </Link>
  );
}
