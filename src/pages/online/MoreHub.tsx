import { useNavigate } from 'react-router-dom';
import { useEngagementSettings } from '@/hooks/useEngagement';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerAccount } from '@/hooks/useCustomerAccount';
import { ArrowLeft, Gift, Store, Bike, Handshake, Heart, Leaf, Star, ChevronRight, User, LogIn } from 'lucide-react';

export default function MoreHub() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profile } = useCustomerAccount();
  const { data: s } = useEngagementSettings();

  if (!s) return <div className="min-h-screen flex items-center justify-center">Loading...</div>;

  const items = [
    { key: 'referral', enabled: s.referral_enabled, label: s.referral_label, desc: s.referral_description, icon: Gift, color: 'bg-pink-100 text-pink-600', route: '/order/invite' },
    { key: 'registration', enabled: s.registration_enabled, label: s.registration_label, desc: s.registration_description, icon: Store, color: 'bg-orange-100 text-orange-600', route: '/order/register-restaurant' },
    { key: 'rider', enabled: s.rider_enabled, label: s.rider_label, desc: s.rider_description, icon: Bike, color: 'bg-blue-100 text-blue-600', route: '/order/become-rider' },
    { key: 'partner', enabled: s.partner_enabled, label: s.partner_label, desc: s.partner_description, icon: Handshake, color: 'bg-purple-100 text-purple-600', route: '/order/become-partner' },
    { key: 'donation', enabled: s.donation_enabled, label: s.donation_label, desc: s.donation_description, icon: Heart, color: 'bg-red-100 text-red-600', route: '/order/donate' },
    { key: 'green', enabled: s.green_enabled, label: s.green_label, desc: s.green_description, icon: Leaf, color: 'bg-green-100 text-green-600', route: '/order/green' },
    { key: 'member_offers', enabled: s.member_offers_enabled, label: s.member_offers_label, desc: s.member_offers_description, icon: Star, color: 'bg-yellow-100 text-yellow-600', route: '/order/member-offers' },
  ].filter(x => x.enabled);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="flex items-center gap-3 px-4 py-3">
          <button onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-base font-bold">More</h1>
        </div>
      </header>

      <div className="p-3 space-y-3">
        {/* Account / Profile card */}
        {user ? (
          <button
            onClick={() => navigate('/order/account')}
            className="w-full bg-gradient-to-br from-primary to-primary/80 text-primary-foreground rounded-2xl p-4 flex items-center gap-3 active:scale-[0.98] transition shadow-md"
          >
            <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur flex items-center justify-center text-lg font-bold shrink-0">
              {(profile?.name || user.email || '?').charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="font-bold text-sm truncate">{profile?.name || 'My Profile'}</p>
              <p className="text-xs opacity-90 truncate">{user.email}</p>
            </div>
            <ChevronRight className="w-5 h-5 opacity-80 shrink-0" />
          </button>
        ) : (
          <button
            onClick={() => navigate('/order/account')}
            className="w-full bg-white rounded-2xl p-4 flex items-center gap-3 hover:bg-gray-50 active:scale-[0.98] transition border-2 border-dashed border-primary/30"
          >
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <LogIn className="w-6 h-6" />
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="font-bold text-sm">Login / Register</p>
              <p className="text-xs text-muted-foreground">Save address once, use many times</p>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
          </button>
        )}

        {items.map((it) => (
          <button key={it.key} onClick={() => navigate(it.route)} className="w-full bg-white rounded-2xl p-4 flex items-center gap-3 hover:bg-gray-50 active:scale-[0.98] transition">
            <div className={`w-12 h-12 rounded-xl ${it.color} flex items-center justify-center shrink-0`}>
              <it.icon className="w-6 h-6" />
            </div>
            <div className="flex-1 text-left min-w-0">
              <p className="font-bold text-sm">{it.label}</p>
              <p className="text-xs text-muted-foreground line-clamp-1">{it.desc}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
          </button>
        ))}
        {items.length === 0 && <p className="text-center text-sm text-muted-foreground p-8">No features active now</p>}
      </div>
    </div>
  );
}
