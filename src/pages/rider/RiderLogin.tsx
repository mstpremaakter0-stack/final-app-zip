import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { Bike } from 'lucide-react';

export default function RiderLogin() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const email = data.session.user.email || '';
      // If session belongs to another panel (online/entry), don't sign it out —
      // just stay on the login page so the rider can log in separately.
      if (email.includes('+online@') || email.includes('+entry@')) return;
      // If this looks like a rider (or unaliased legacy), check the riders table.
      const { data: rider } = await supabase
        .from('riders')
        .select('id')
        .eq('user_id', data.session.user.id)
        .maybeSingle();
      if (rider) nav('/rider', { replace: true });
    });
  }, [nav]);

  const handleLogin = async () => {
    setBusy(true);
    const { toAuthEmail } = await import('@/lib/appEmail');
    const aliased = toAuthEmail(email, 'rider');
    let { error } = await supabase.auth.signInWithPassword({ email: aliased, password });
    if (error) {
      // Legacy rider accounts created before per-app aliasing — fall back.
      const fb = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      error = fb.error;
    }
    if (error) { setBusy(false); return toast.error('Wrong email or password for Rider'); }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusy(false); return; }
    const { getPanelAccess, panelDeniedMessage } = await import('@/lib/panelAccess');
    const access = await getPanelAccess(user.id);
    const denied = panelDeniedMessage('rider', access);
    setBusy(false);
    if (denied) { await supabase.auth.signOut(); return toast.error(denied); }
    nav('/rider', { replace: true });
  };


  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
      <Card className="w-full max-w-sm bg-zinc-900 border-zinc-800 text-white">
        <CardContent className="p-6 space-y-4">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-full flex items-center justify-center" style={{ background: '#D6246E' }}>
              <Bike className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold">Flavor Rider</h1>
            <p className="text-xs text-zinc-400">লগইন করুন</p>
          </div>

          <Input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="bg-zinc-800 border-zinc-700" />
          <Input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="bg-zinc-800 border-zinc-700" />

          <Button onClick={handleLogin} disabled={busy} className="w-full" style={{ background: '#D6246E' }}>
            {busy ? '...' : 'লগইন'}
          </Button>

          <div className="border-t border-zinc-800 pt-3 text-center space-y-2">
            <p className="text-xs text-zinc-400">নতুন রাইডার? রেজিস্টার করতে full আবেদন পূরণ করুন</p>
            <a
              href="/rider/apply"
              className="block w-full py-2 rounded text-sm font-medium"
              style={{ background: '#D6246E' }}
            >
              📋 রেজিস্টার / Apply করুন
            </a>
            <p className="text-[10px] text-zinc-500">Admin approve করলে email এ জানানো হবে — তারপর login করতে পারবেন</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
