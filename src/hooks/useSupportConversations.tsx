import { useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOwnerRestaurant } from "@/hooks/useOwnerRestaurant";

export type SupportConversation = {
  id: string;
  restaurant_id: string;
  owner_user_id: string;
  owner_name: string;
  owner_email: string;
  subject: string;
  status: "open" | "pending" | "closed";
  last_message_at: string;
  owner_unread_count: number;
  admin_unread_count: number;
  created_at: string;
  updated_at: string;
};

export type SupportMessage = {
  id: string;
  conversation_id: string;
  sender_role: "owner" | "admin";
  sender_user_id: string;
  sender_name: string;
  body: string;
  created_at: string;
};

/* ---------------- Owner-side ---------------- */

export const useOwnerSupportConversations = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["support-conversations", "owner", restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_conversations")
        .select("id,restaurant_id,owner_user_id,owner_name,owner_email,subject,status,last_message_at,owner_unread_count,admin_unread_count,created_at,updated_at")
        .eq("restaurant_id", restaurant!.id)
        .order("last_message_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as SupportConversation[];
    },
  });

  useEffect(() => {
    if (!restaurant?.id) return;
    const ch = supabase
      .channel(`support-conv-owner-${restaurant.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_conversations", filter: `restaurant_id=eq.${restaurant.id}` },
        () => qc.invalidateQueries({ queryKey: ["support-conversations", "owner", restaurant.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurant?.id, qc]);

  return query;
};

export const useCreateSupportConversation = () => {
  const { user } = useAuth();
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ subject, message }: { subject: string; message: string }) => {
      if (!user || !restaurant) throw new Error("Not ready");
      const ownerName = (user.user_metadata as any)?.full_name || user.email?.split("@")[0] || "Owner";
      const { data: conv, error } = await supabase
        .from("support_conversations")
        .insert({
          restaurant_id: restaurant.id,
          owner_user_id: user.id,
          owner_name: ownerName,
          owner_email: user.email || "",
          subject: subject.trim().slice(0, 200),
        })
        .select()
        .single();
      if (error) throw error;
      const { error: mErr } = await supabase.from("support_messages").insert({
        conversation_id: conv.id,
        sender_role: "owner",
        sender_user_id: user.id,
        sender_name: ownerName,
        body: message.trim().slice(0, 5000),
      });
      if (mErr) throw mErr;
      return conv as SupportConversation;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-conversations", "owner"] });
    },
  });
};

/* ---------------- Admin-side ---------------- */

export const useAdminSupportConversations = (statusFilter: "all" | "open" | "pending" | "closed" = "all") => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["support-conversations", "admin", statusFilter],
    queryFn: async () => {
      let q = supabase
        .from("support_conversations")
        .select("id,restaurant_id,owner_user_id,owner_name,owner_email,subject,status,last_message_at,owner_unread_count,admin_unread_count,created_at,updated_at")
        .order("last_message_at", { ascending: false })
        .limit(200);
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as SupportConversation[];
    },
    staleTime: 0,
  });

  useEffect(() => {
    const ch = supabase
      .channel(`support-conv-admin`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_conversations" },
        () => qc.invalidateQueries({ queryKey: ["support-conversations", "admin"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  return query;
};

export const useAdminUnreadCount = () => {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["support-admin-unread-total"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_conversations")
        .select("admin_unread_count")
        .gt("admin_unread_count", 0)
        .limit(500);
      if (error) return 0;
      return (data ?? []).reduce((s, r: any) => s + (r.admin_unread_count || 0), 0);
    },
    staleTime: 10_000,
  });
  useEffect(() => {
    const ch = supabase
      .channel(`support-admin-unread-${Math.random().toString(36).slice(2, 9)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_conversations" },
        () => qc.invalidateQueries({ queryKey: ["support-admin-unread-total"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);
  return query;
};

/* ---------------- Messages (shared) ---------------- */

export const useSupportMessages = (conversationId: string | null) => {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["support-messages", conversationId],
    enabled: !!conversationId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_messages")
        .select("id,conversation_id,sender_role,sender_user_id,sender_name,body,created_at")
        .eq("conversation_id", conversationId!)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SupportMessage[];
    },
  });

  useEffect(() => {
    if (!conversationId) return;
    const ch = supabase
      .channel(`support-msg-${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `conversation_id=eq.${conversationId}` },
        () => qc.invalidateQueries({ queryKey: ["support-messages", conversationId] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [conversationId, qc]);

  return query;
};

export const useSendSupportMessage = (role: "owner" | "admin") => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, body }: { conversationId: string; body: string }) => {
      if (!user) throw new Error("Not authenticated");
      const senderName = (user.user_metadata as any)?.full_name || user.email?.split("@")[0] || (role === "admin" ? "Admin" : "Owner");
      const { error } = await supabase.from("support_messages").insert({
        conversation_id: conversationId,
        sender_role: role,
        sender_user_id: user.id,
        sender_name: senderName,
        body: body.trim().slice(0, 5000),
      });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["support-messages", vars.conversationId] });
      qc.invalidateQueries({ queryKey: ["support-conversations"] });
    },
  });
};

export const useMarkConversationRead = (role: "owner" | "admin") => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (conversationId: string) => {
      const patch = role === "owner" ? { owner_unread_count: 0 } : { admin_unread_count: 0 };
      const { error } = await supabase.from("support_conversations").update(patch).eq("id", conversationId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-conversations"] });
      qc.invalidateQueries({ queryKey: ["support-admin-unread-total"] });
    },
  });
};

export const useUpdateConversationStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ conversationId, status }: { conversationId: string; status: "open" | "pending" | "closed" }) => {
      const { error } = await supabase.from("support_conversations").update({ status }).eq("id", conversationId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["support-conversations"] }),
  });
};
