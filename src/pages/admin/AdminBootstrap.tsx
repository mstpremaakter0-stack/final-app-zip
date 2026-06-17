import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ShieldPlus } from "lucide-react";
import { toast } from "@/hooks/use-toast";

/**
 * One-time setup: creates the very first super admin.
 * URL: /admin-portal-x7k9/setup
 * After a super admin exists, this page refuses to do anything.
 */
const AdminBootstrap = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const claim = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("bootstrap_super_admin");
    setBusy(false);
    const res = data as { success: boolean; error?: string } | null;
    if (error || !res?.success) {
      toast({ title: "Could not claim", description: res?.error ?? error?.message, variant: "destructive" });
      return;
    }
    toast({ title: "You are now super admin" });
    navigate("/admin-portal-x7k9/overview");
  };

  const signUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: `${window.location.origin}/admin-portal-x7k9/setup` },
    });
    setBusy(false);
    if (error) return toast({ title: "Sign up failed", description: error.message, variant: "destructive" });
    toast({ title: "Account created", description: "Check email if confirmation required, then sign in." });
  };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) toast({ title: "Sign in failed", description: error.message, variant: "destructive" });
  };

  return (
    <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-background to-secondary/30">
      <Card className="w-full max-w-md p-6">
        <div className="flex items-center gap-2 mb-2">
          <ShieldPlus className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-extrabold">First-time admin setup</h1>
        </div>
        <p className="text-sm text-muted-foreground mb-5">
          Create or sign in with your dedicated admin account, then claim super admin.
          This page only works once.
        </p>

        {!user ? (
          <Tabs defaultValue="signup">
            <TabsList className="grid grid-cols-2 w-full">
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
              <TabsTrigger value="signin">Sign In</TabsTrigger>
            </TabsList>
            <TabsContent value="signup">
              <form onSubmit={signUp} className="space-y-3 mt-3">
                <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                <div><Label>Password</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} /></div>
                <Button type="submit" className="w-full" disabled={busy}>Create admin account</Button>
              </form>
            </TabsContent>
            <TabsContent value="signin">
              <form onSubmit={signIn} className="space-y-3 mt-3">
                <div><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
                <div><Label>Password</Label><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
                <Button type="submit" className="w-full" disabled={busy}>Sign in</Button>
              </form>
            </TabsContent>
          </Tabs>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">Signed in as <span className="font-mono">{user.email}</span></p>
            <Button onClick={claim} disabled={busy} className="w-full">
              Claim super admin
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
};

export default AdminBootstrap;
