import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Trash2, Search } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { SkeletonList } from "@/components/admin/AdminSkeleton";

const AdminAdmins = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [email, setEmail] = useState("");
  const [foundUser, setFoundUser] = useState<{ user_id: string; email: string } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-admins"],
    queryFn: async () => {
      const { data: roles } = await supabase
        .from("user_roles").select("id, user_id, created_at").eq("role", "super_admin");
      const ids = (roles ?? []).map((r) => r.user_id);
      if (!ids.length) return [];
      const { data: profs } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      return (roles ?? []).map((r) => ({
        ...r,
        full_name: profs?.find((p) => p.id === r.user_id)?.full_name ?? "—",
      }));
    },
  });

  const lookup = useMutation({
    mutationFn: async (em: string) => {
      const { data, error } = await supabase.functions.invoke("admin-promote-by-email", {
        body: { action: "lookup", email: em },
      });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      return data as { user_id: string; email: string };
    },
    onSuccess: (d) => {
      setFoundUser(d);
      toast({ title: "User found", description: d.email });
    },
    onError: (e: Error) => {
      setFoundUser(null);
      toast({ title: "Not found", description: e.message, variant: "destructive" });
    },
  });

  const promote = useMutation({
    mutationFn: async (em: string) => {
      const { data, error } = await supabase.functions.invoke("admin-promote-by-email", {
        body: { action: "promote", email: em },
      });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: () => {
      toast({ title: "Admin promoted ✅" });
      setEmail("");
      setFoundUser(null);
      qc.invalidateQueries({ queryKey: ["admin-admins"] });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("user_roles").delete().eq("id", id);
      if (error) throw error;
      await supabase.from("admin_actions").insert({
        admin_user_id: user!.id, action: "revoke_super_admin", target_type: "user_role", target_id: id,
      });
    },
    onSuccess: () => {
      toast({ title: "Admin removed" });
      qc.invalidateQueries({ queryKey: ["admin-admins"] });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const trimmed = email.trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);

  return (
    <div className="p-4 md:p-6 max-w-3xl">
      <h2 className="text-2xl font-extrabold mb-1">Super Admins</h2>
      <p className="text-sm text-muted-foreground mb-6">Manage who can access this portal.</p>

      <Card className="p-4 mb-6">
        <h3 className="font-bold mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Promote by email</h3>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1">
            <Label htmlFor="email" className="text-xs">User email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setFoundUser(null); }}
              placeholder="user@example.com"
              onKeyDown={(e) => { if (e.key === "Enter" && isValidEmail) lookup.mutate(trimmed); }}
            />
          </div>
          <Button
            variant="outline"
            className="self-end"
            onClick={() => lookup.mutate(trimmed)}
            disabled={!isValidEmail || lookup.isPending}
          >
            <Search className="w-4 h-4 mr-1" /> {lookup.isPending ? "Searching..." : "Find"}
          </Button>
        </div>

        {foundUser && (
          <div className="mt-3 p-3 rounded-md border bg-muted/30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium truncate">{foundUser.email}</p>
              <p className="text-xs text-muted-foreground font-mono truncate">{foundUser.user_id}</p>
            </div>
            <Button
              size="sm"
              onClick={() => promote.mutate(trimmed)}
              disabled={promote.isPending}
            >
              {promote.isPending ? "Promoting..." : "Promote to admin"}
            </Button>
          </div>
        )}

        <p className="text-xs text-muted-foreground mt-2">
          The user must sign up first. Then enter their email here to promote them.
        </p>
      </Card>

      {isLoading ? <SkeletonList rows={3} /> : (
        <div className="space-y-2">
          {(data ?? []).map((a) => (
            <Card key={a.id} className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium truncate">{a.full_name}</p>
                <p className="text-xs text-muted-foreground font-mono truncate">{a.user_id}</p>
              </div>
              {a.user_id === user?.id ? (
                <span className="text-xs text-muted-foreground">You</span>
              ) : (
                <Button size="sm" variant="destructive"
                  onClick={() => { if (confirm("Revoke this admin?")) revoke.mutate(a.id); }}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminAdmins;
