import { useEffect, useState } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useIsSuperAdmin } from "@/hooks/useIsSuperAdmin";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ShieldAlert, Lock, HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "@/hooks/use-toast";

const SESSION_KEY = "admin_code_verified_at";
const TTL_MS = 30 * 60 * 1000; // 30 min

export const AdminGate = () => {
  const { user, loading } = useAuth();
  const { data: isAdmin, isLoading: roleLoading } = useIsSuperAdmin();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const stamp = sessionStorage.getItem(SESSION_KEY);
    if (stamp && Date.now() - Number(stamp) < TTL_MS) setVerified(true);
  }, []);

  if (loading || roleLoading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading...</div>;
  }
  if (!user) return <Navigate to="/auth" replace />;

  // Hacker-proof: if not super admin, show 404-like page (no hint admin exists)
  if (!isAdmin) {
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center">
        <div>
          <h1 className="text-6xl font-extrabold mb-2">404</h1>
          <p className="text-muted-foreground">Page not found</p>
          <Button variant="link" onClick={() => navigate("/")}>Go home</Button>
        </div>
      </div>
    );
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    const { data, error } = await supabase.functions.invoke("verify-admin-code", { body: { code } });
    setVerifying(false);
    const errMsg = (data?.error ?? error?.message ?? "").toString();
    if (errMsg.toLowerCase().includes("invalid session") || errMsg.toLowerCase().includes("not authenticated")) {
      toast({ title: "Session expired", description: "আবার login করুন।", variant: "destructive" });
      await supabase.auth.signOut();
      navigate("/auth", { replace: true });
      return;
    }
    if (error || !data?.success) {
      toast({ title: "Wrong code", description: data?.error ?? "Try again", variant: "destructive" });
      setCode("");
      return;
    }
    sessionStorage.setItem(SESSION_KEY, String(Date.now()));
    setVerified(true);
  };

  if (!verified) {
    return (
      <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-background to-secondary/30">
        <Card className="p-6 w-full max-w-sm">
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert className="w-6 h-6 text-primary" />
            <h2 className="text-xl font-bold">Admin Access</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">Enter the access code to continue.</p>
          <form onSubmit={handleVerify} className="space-y-3">
            <div>
              <Label htmlFor="code">Access code</Label>
              <Input
                id="code"
                type="password"
                autoFocus
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="••••••••"
              />
            </div>
            <Button type="submit" className="w-full" disabled={verifying || !code}>
              <Lock className="w-4 h-4 mr-2" />
              {verifying ? "Verifying..." : "Unlock"}
            </Button>
          </form>
          <div className="mt-4 pt-4 border-t border-border">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="w-full flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Forgot code?
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 text-sm" align="center">
                <p className="font-semibold mb-2">🔐 Code Recovery</p>
                <p className="text-muted-foreground text-xs leading-relaxed mb-3">
                  Access code-টা super admin দ্বারা সেট করা। ভুলে গেলে support team-কে contact করুন:
                </p>
                <div className="space-y-1.5 text-xs">
                  <a
                    href="mailto:support@flavor.app"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    📧 support@flavor.app
                  </a>
                  <a
                    href="https://wa.me/8801700000000"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    💬 WhatsApp: +880 1700-000000
                  </a>
                </div>
                <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
                  Identity verify করার পর নতুন code issue করা হবে।
                </p>
              </PopoverContent>
            </Popover>
          </div>
        </Card>
      </div>
    );
  }

  return <Outlet />;
};
