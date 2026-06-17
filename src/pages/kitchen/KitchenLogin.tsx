import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { ChefHat } from 'lucide-react';
import { useStaffSession } from '@/hooks/useStaffSession';
import { useTrapBack } from '@/hooks/useTrapBack';
import { unlockVoice } from '@/lib/banglaVoice';

const KitchenLogin = () => {
  useTrapBack();
  const { slug: slugParam } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const { session, verifyPinWithSlug, logout } = useStaffSession();
  const [slug, setSlug] = useState(slugParam ?? '');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);

  // Already a chef session active → go straight to kitchen dashboard
  useEffect(() => {
    if (session && session.staff_role === 'chef') {
      navigate('/kitchen/dashboard', { replace: true });
    }
  }, [session, navigate]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    // CRITICAL: unlock voice synchronously on this real user gesture so the
    // kitchen display can speak/beep automatically afterwards without further taps.
    void unlockVoice();
    if (!slug.trim()) {
      toast({ title: 'Restaurant দরকার', description: 'মালিকের দেওয়া link থেকে আসুন', variant: 'destructive' });
      return;
    }
    if (pin.length < 4) {
      toast({ title: 'PIN ছোট', description: '4-6 digit PIN দিন', variant: 'destructive' });
      return;
    }
    setLoading(true);
    const res = await verifyPinWithSlug(slug, pin);
    setLoading(false);
    if (!res.success) {
      toast({
        title: 'লগইন ব্যর্থ',
        description: res.error === 'restaurant_not_found' ? 'Restaurant পাওয়া যায়নি' : 'PIN ভুল',
        variant: 'destructive',
      });
      setPin('');
      return;
    }
    // Re-read session from localStorage via the hook returns through next render;
    // but verifyPinWithSlug updates state synchronously. Read fresh role from localStorage to be safe.
    try {
      const raw = localStorage.getItem('flavor_staff_session_v1');
      const s = raw ? JSON.parse(raw) : null;
      if (s?.staff_role !== 'chef') {
        logout();
        toast({
          title: 'Access Denied',
          description: 'এই PIN kitchen access এর জন্য না — শুধু Chef role এর staff এই page এ ঢুকতে পারে',
          variant: 'destructive',
        });
        setPin('');
        return;
      }
    } catch {
      // ignore
    }
    navigate('/kitchen/dashboard', { replace: true });
  };

  const append = (d: string) => {
    // Each keypad press is a user gesture — keep priming the AudioContext + TTS
    void unlockVoice();
    if (pin.length < 6) setPin(pin + d);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/10 via-background to-accent/10 flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 shadow-2xl">
        <div className="text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/15 mx-auto mb-3 grid place-items-center">
            <ChefHat className="w-7 h-7 text-primary" />
          </div>
          <h1 className="text-2xl font-extrabold">🍳 Kitchen Login</h1>
          <p className="text-sm text-muted-foreground">PIN দিয়ে Kitchen Dashboard এ ঢুকুন</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {!slugParam && (
            <div>
              <Label>Restaurant slug</Label>
              <Input
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().trim())}
                placeholder="যেমন: my-restaurant"
                autoCapitalize="off"
                autoCorrect="off"
                required
              />
              <p className="text-[11px] text-muted-foreground mt-1">মালিক যে link দিয়েছে সেটা ব্যবহার করুন</p>
            </div>
          )}

          {slugParam && (
            <div className="text-center text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{slugParam}</span>
            </div>
          )}

          <div>
            <Label>PIN (4-6 digits)</Label>
            <div className="text-center text-3xl font-mono tracking-widest h-14 grid place-items-center bg-muted rounded-lg mt-1 mb-3">
              {pin.split('').map(() => '●').join(' ') || <span className="text-muted-foreground text-base font-sans">PIN</span>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <Button key={d} type="button" variant="outline" size="lg" className="h-14 text-xl font-bold" onClick={() => append(d)}>
                  {d}
                </Button>
              ))}
              <Button type="button" variant="ghost" size="lg" className="h-14" onClick={() => setPin('')}>Clear</Button>
              <Button type="button" variant="outline" size="lg" className="h-14 text-xl font-bold" onClick={() => append('0')}>0</Button>
              <Button type="button" variant="ghost" size="lg" className="h-14" onClick={() => setPin(pin.slice(0, -1))}>←</Button>
            </div>
          </div>

          <Button type="submit" className="w-full h-12 text-base font-bold" disabled={loading || pin.length < 4}>
            {loading ? 'যাচাই হচ্ছে...' : 'Kitchen এ ঢুকুন'}
          </Button>
        </form>

        <div className="text-center mt-4">
          <Link to="/" className="text-xs text-muted-foreground hover:text-primary">← হোমে ফিরুন</Link>
        </div>
      </Card>
    </div>
  );
};

export default KitchenLogin;
