import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShieldAlert } from 'lucide-react';

const ProtectedRouteImpl = ({ children }: { children: React.ReactNode }) => {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [isStaff, setIsStaff] = useState<boolean | null>(null);
  const [otherRole, setOtherRole] = useState<'rider' | 'entry' | 'customer' | null>(null);

  useEffect(() => {
    if (!user) { setIsStaff(null); setOtherRole(null); return; }
    (async () => {
      const [{ data: staff }, { data: rider }, { data: entry }, { data: ownerR }] = await Promise.all([
        supabase.rpc('is_staff_user', { _user_id: user.id }),
        supabase.from('riders').select('id').eq('user_id', user.id).maybeSingle(),
        supabase.from('entry_users').select('id').eq('user_id', user.id).maybeSingle(),
        supabase.from('restaurants').select('id').eq('owner_id', user.id).limit(1).maybeSingle(),
      ]);
      setIsStaff(!!staff);
      if (rider) setOtherRole('rider');
      else if (entry && !ownerR && !staff) setOtherRole('entry');
      else setOtherRole(null);
    })();
  }, [user]);

  if (loading || (user && isStaff === null)) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading...</div>;
  }
  if (!user) return <Navigate to="/auth" replace />;

  if (otherRole === 'rider') return <Navigate to="/rider" replace />;
  if (otherRole === 'entry') return <Navigate to="/entry/dashboard" replace />;


  if (isStaff) {
    return (
      <div className="min-h-screen grid place-items-center p-6 bg-background">
        <Card className="p-8 max-w-md text-center">
          <div className="w-14 h-14 rounded-full bg-destructive/10 mx-auto mb-4 grid place-items-center">
            <ShieldAlert className="w-7 h-7 text-destructive" />
          </div>
          <h1 className="text-xl font-extrabold mb-2">এই পেজে আপনার access নেই</h1>
          <p className="text-sm text-muted-foreground mb-5">
            আপনি একজন staff member। আপনি শুধু Staff Dashboard দেখতে পারবেন। Owner panel শুধু restaurant মালিকের জন্য।
          </p>
          <div className="flex gap-2 justify-center">
            <Button onClick={() => navigate('/staff/dashboard')}>Staff Dashboard এ যান</Button>
            <Button variant="outline" onClick={async () => { await signOut(); navigate('/staff/login'); }}>লগআউট</Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};

export const ProtectedRoute = ProtectedRouteImpl;
