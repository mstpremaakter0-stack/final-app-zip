import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LateOrder {
  id: string;
  order_code: string;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  total: number | null;
  status: string;
  source: string | null;
  order_type: "online" | "qr";
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_phone: string | null;
}

export interface LateOrdersResult {
  rows: LateOrder[];
  totalPending: number;
  fetchedAt: number;
}

const FIVE_MIN_MS = 5 * 60 * 1000;

/**
 * Super-admin: pending orders older than 5 minutes that the restaurant hasn't
 * accepted yet. Covers BOTH online_orders (delivery/pickup) AND dine-in orders
 * (orders table — QR scan at table).
 */
export function useLateOrders(limit: number = 30) {
  return useQuery({
    queryKey: ["late-orders", limit],
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 30_000,
    queryFn: async (): Promise<LateOrdersResult> => {
      const cutoff = new Date(Date.now() - FIVE_MIN_MS).toISOString();

      // 1a) Late online orders (delivery / pickup / hub)
      const { data: onlineData, error: onlineErr } = await supabase
        .from("online_orders")
        .select(
          "id,order_code,created_at,customer_name,customer_phone,total,status,source,restaurant_id"
        )
        .eq("status", "pending" as never)
        .lt("created_at", cutoff)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (onlineErr) throw onlineErr;

      // 1b) Late QR / dine-in orders (orders table)
      const { data: qrData } = await (supabase as any)
        .from("orders")
        .select(
          "id,table_number,created_at,customer_name,customer_phone,total,status,restaurant_id"
        )
        .eq("status", "pending")
        .lt("created_at", cutoff)
        .order("created_at", { ascending: false })
        .limit(limit);

      // 2) total pending online count (diagnostic)
      const { count: totalPending } = await supabase
        .from("online_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending" as never);

      // 3) resolve restaurant name+phone in a single batched query
      const allRestaurantIds = Array.from(
        new Set(
          [
            ...(onlineData ?? []).map((r: any) => r.restaurant_id),
            ...(qrData ?? []).map((r: any) => r.restaurant_id),
          ].filter(Boolean)
        )
      ) as string[];

      let restMap: Record<string, { name: string | null; phone: string | null }> = {};
      if (allRestaurantIds.length) {
        const { data: rests } = await supabase
          .from("restaurants")
          .select("id,name,phone")
          .in("id", allRestaurantIds);
        for (const r of rests ?? []) {
          restMap[(r as any).id] = {
            name: (r as any).name ?? null,
            phone: (r as any).phone ?? null,
          };
        }
      }

      const mapOnline = (r: any): LateOrder => ({
        id: r.id,
        order_code: r.order_code ?? `#${r.id.slice(0, 6)}`,
        created_at: r.created_at,
        customer_name: r.customer_name,
        customer_phone: r.customer_phone,
        total: r.total,
        status: r.status,
        source: r.source ?? null,
        order_type: "online",
        restaurant_id: r.restaurant_id,
        restaurant_name: r.restaurant_id ? restMap[r.restaurant_id]?.name ?? null : null,
        restaurant_phone: r.restaurant_id ? restMap[r.restaurant_id]?.phone ?? null : null,
      });

      const mapQr = (r: any): LateOrder => ({
        id: r.id,
        order_code: `টেবিল ${r.table_number ?? "?"}`,
        created_at: r.created_at,
        customer_name: r.customer_name,
        customer_phone: r.customer_phone,
        total: r.total,
        status: r.status,
        source: "qr",
        order_type: "qr",
        restaurant_id: r.restaurant_id,
        restaurant_name: r.restaurant_id ? restMap[r.restaurant_id]?.name ?? null : null,
        restaurant_phone: r.restaurant_id ? restMap[r.restaurant_id]?.phone ?? null : null,
      });

      const rows: LateOrder[] = [
        ...(onlineData ?? []).map(mapOnline),
        ...(qrData ?? []).map(mapQr),
      ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

      return {
        rows,
        totalPending: totalPending ?? 0,
        fetchedAt: Date.now(),
      };
    },
  });
}
