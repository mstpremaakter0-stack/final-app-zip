import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTrackOnlineOrder } from '@/hooks/useOnlineDelivery';
import OrderChat from '@/components/shared/OrderChat';

export default function OnlineOrderChat() {
  const { code, counterpart } = useParams<{ code: string; counterpart: 'owner' | 'rider' }>();
  const nav = useNavigate();
  const { data: order, isLoading } = useTrackOnlineOrder(code);

  if (!code || (counterpart !== 'owner' && counterpart !== 'rider')) {
    return <Navigate to="/order/track" replace />;
  }

  if (isLoading) return <p className="p-8 text-center">লোড হচ্ছে...</p>;
  if (!order) return <p className="p-8 text-center">অর্ডার পাওয়া যায়নি</p>;

  const title =
    counterpart === 'rider' ? 'রাইডারের সাথে মেসেজ' : 'রেস্তোরাঁর সাথে মেসেজ';
  const subtitle =
    counterpart === 'rider'
      ? 'রাইডারের সাথে সরাসরি কথা বলুন'
      : 'রেস্তোরাঁর সাথে সরাসরি কথা বলুন';

  return (
    <div className="h-[100dvh] bg-background flex flex-col">
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3 shadow shrink-0">
        <button
          onClick={() => nav(`/order/track/${code}`)}
          className="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-white/15"
          aria-label="ফিরে যান"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="font-bold leading-tight truncate">{title}</p>
          <p className="text-[11px] opacity-80 leading-tight truncate">
            অর্ডার {order.order_code} · {subtitle}
          </p>
        </div>
      </header>

      <main className="flex-1 min-h-0 p-2">
        <OrderChat
          onlineOrderId={order.id}
          restaurantId={order.restaurant_id}
          role="customer"
          counterpart={counterpart}
          senderName={order.customer_name}
        />
      </main>
    </div>
  );
}

