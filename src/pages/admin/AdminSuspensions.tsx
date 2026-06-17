import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Ban, RotateCcw, Search, ShieldAlert } from "lucide-react";
import { toast } from "@/hooks/use-toast";

const AdminSuspensions = () => {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const { data: suspended, isLoading } = useQuery({
    queryKey: ["admin-suspended-restaurants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("id, name, slug, phone, suspended_at, suspension_reason")
        .eq("is_suspended", true)
        .order("suspended_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: searchResults } = useQuery({
    queryKey: ["admin-restaurant-search", search],
    enabled: search.trim().length >= 2,
    queryFn: async () => {
      const { data } = await supabase
        .from("restaurants")
        .select("id, name, slug, is_suspended")
        .or(`name.ilike.%${search}%,slug.ilike.%${search}%,phone.ilike.%${search}%`)
        .limit(20);
      return data ?? [];
    },
  });

  const suspend = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase
        .from("restaurants")
        .update({ is_suspended: true, suspension_reason: reason } as any)
        .eq("id", id);
      if (error) throw error;
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("admin_actions").insert({
        admin_user_id: user?.id ?? "",
        action: "restaurant_suspend",
        target_type: "restaurant",
        target_id: id,
        metadata: { reason },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-suspended-restaurants"] });
      qc.invalidateQueries({ queryKey: ["admin-restaurant-search"] });
      toast({ title: "Suspended" });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const unsuspend = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("restaurants")
        .update({ is_suspended: false, suspension_reason: null } as any)
        .eq("id", id);
      if (error) throw error;
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("admin_actions").insert({
        admin_user_id: user?.id ?? "",
        action: "restaurant_unsuspend",
        target_type: "restaurant",
        target_id: id,
        metadata: {},
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-suspended-restaurants"] });
      qc.invalidateQueries({ queryKey: ["admin-restaurant-search"] });
      toast({ title: "Unsuspended" });
    },
  });

  const handleSuspend = (id: string, name: string) => {
    const reason = prompt(`${name} ke suspend korar reason likho:`);
    if (!reason || !reason.trim()) return;
    suspend.mutate({ id, reason: reason.trim() });
  };

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-5 h-5 text-destructive" />
        <h1 className="text-2xl font-bold">Restaurant Suspensions</h1>
        {suspended && suspended.length > 0 && (
          <Badge variant="destructive">{suspended.length} suspended</Badge>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Suspend korle restaurant customer-facing menu off hoye jabe & owner login ase kintu shob locked.
      </p>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold flex items-center gap-2"><Search className="w-4 h-4" /> Suspend a Restaurant</h2>
        <Input
          placeholder="Name, slug ba phone diye search koro (min 2 char)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search.trim().length >= 2 && (
          <div className="space-y-1 max-h-72 overflow-y-auto">
            {(searchResults ?? []).length === 0 && (
              <p className="text-xs text-muted-foreground py-2">No matches.</p>
            )}
            {searchResults?.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-secondary/40">
                <div className="min-w-0">
                  <p className="font-medium truncate">{r.name}</p>
                  <p className="text-xs text-muted-foreground truncate">/{r.slug}</p>
                </div>
                {r.is_suspended ? (
                  <Badge variant="destructive">Already suspended</Badge>
                ) : (
                  <Button size="sm" variant="destructive" onClick={() => handleSuspend(r.id, r.name)}>
                    <Ban className="w-4 h-4 mr-1" /> Suspend
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold">Currently Suspended</h2>
        {(!suspended || suspended.length === 0) && (
          <p className="text-sm text-muted-foreground py-4">Konono suspended restaurant nei 🎉</p>
        )}
        <div className="space-y-2">
          {suspended?.map((r: any) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
              <div className="min-w-0">
                <p className="font-semibold truncate">{r.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  /{r.slug} · suspended {r.suspended_at ? new Date(r.suspended_at).toLocaleDateString() : ""}
                </p>
                {r.suspension_reason && (
                  <p className="text-xs text-destructive mt-1">Reason: {r.suspension_reason}</p>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => unsuspend.mutate(r.id)} disabled={unsuspend.isPending}>
                <RotateCcw className="w-4 h-4 mr-1" /> Unsuspend
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default AdminSuspensions;
