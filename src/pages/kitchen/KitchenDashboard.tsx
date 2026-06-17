import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ChefHat, Volume2, VolumeX, LogOut } from 'lucide-react';
import { unlockVoice } from '@/lib/banglaVoice';
import { useStaffSession } from '@/hooks/useStaffSession';
import { useVoiceMute } from '@/hooks/useVoiceMute';
import { KitchenView } from '@/components/kitchen/KitchenView';
import { KitchenOnlineOrdersPanel } from '@/components/kitchen/KitchenOnlineOrdersPanel';
import { StandaloneOrderNotifier } from '@/components/kitchen/StandaloneOrderNotifier';
import { VoiceUnlockOverlay } from '@/components/kitchen/VoiceUnlockOverlay';

const KitchenDashboard = () => {
  const { session, logout } = useStaffSession();
  const navigate = useNavigate();
  const { muted, toggle: toggleMute } = useVoiceMute();

  useEffect(() => {
    if (!session || session.staff_role !== 'chef') {
      navigate('/kitchen-login', { replace: true });
    }
  }, [session, navigate]);

  if (!session || session.staff_role !== 'chef') return null;

  const handleLogout = () => {
    const slug = session.restaurant_slug;
    logout();
    navigate(slug ? `/kitchen-login/${slug}` : '/kitchen-login', { replace: true });
  };

  const handleToggleMute = () => {
    unlockVoice();
    toggleMute();
  };

  return (
    <div
      className="min-h-screen bg-background"
      style={session.primary_color ? ({ ['--primary' as any]: session.primary_color } as any) : undefined}
    >
      <header className="sticky top-0 z-30 bg-card border-b shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-2 flex-wrap">
          <div className="w-10 h-10 rounded-xl bg-primary/15 grid place-items-center shrink-0">
            <ChefHat className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-base md:text-lg font-extrabold truncate">🍳 Kitchen — {session.restaurant_name}</h1>
            <p className="text-[11px] text-muted-foreground truncate">
              Chef: <span className="font-semibold text-foreground">{session.name}</span>
            </p>
          </div>
          <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={handleToggleMute} aria-label={muted ? 'Unmute voice' : 'Mute voice'}>
            {muted ? <VolumeX className="w-4 h-4 text-destructive" /> : <Volume2 className="w-4 h-4 text-primary" />}
            <span className="hidden sm:inline text-xs">{muted ? 'Voice Off' : 'Voice On'}</span>
          </Button>
          <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={handleLogout}>
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline text-xs">Logout</span>
          </Button>
        </div>
      </header>

      <StandaloneOrderNotifier session={session} />
      <VoiceUnlockOverlay />

      <main>
        <div className="p-4 md:p-6 max-w-6xl mx-auto">
          <KitchenOnlineOrdersPanel restaurantId={session.restaurant_id} />
        </div>
        <KitchenView
          restaurantId={session.restaurant_id}
          mode="kitchen-standalone"
          staffSession={session}
        />
      </main>
    </div>
  );
};

export default KitchenDashboard;
