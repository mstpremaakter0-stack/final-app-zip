import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function OnlineResetPassword() {
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Supabase auto-handles the recovery token from the URL hash via detectSessionInUrl
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const submit = async () => {
    if (password.length < 6) return toast.error('পাসওয়ার্ড অন্তত ৬ অক্ষর');
    if (password !== confirm) return toast.error('পাসওয়ার্ড মিলছে না');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('পাসওয়ার্ড আপডেট হয়েছে');
    nav('/order/account');
  };

  return (
    <div className="min-h-screen bg-muted/20 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-base">নতুন পাসওয়ার্ড সেট করুন</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!ready && (
            <p className="text-xs text-muted-foreground">
              রিকভারি লিংক ভেরিফাই হচ্ছে... যদি কিছু না হয়, ইমেইল থেকে আবার লিংক ক্লিক করুন।
            </p>
          )}
          <div><Label className="text-xs">নতুন পাসওয়ার্ড</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div><Label className="text-xs">আবার লিখুন</Label><Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          <Button onClick={submit} disabled={busy || !ready} className="w-full">পাসওয়ার্ড আপডেট</Button>
        </CardContent>
      </Card>
    </div>
  );
}
