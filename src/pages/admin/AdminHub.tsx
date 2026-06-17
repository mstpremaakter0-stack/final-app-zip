import { useMemo, useState } from "react";
import { NavLink, useParams, Navigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { adminGroups, ADMIN_HUB_BASE } from "./adminNav";
import { useAdminUnreadCount } from "@/hooks/useSupportConversations";

const AdminHub = () => {
  const { groupId } = useParams<{ groupId: string }>();
  const group = adminGroups.find((g) => g.id === groupId);
  const { data: supportUnread = 0 } = useAdminUnreadCount();

  const subgroups = group?.subgroups ?? [];
  const [activeSub, setActiveSub] = useState<string>(subgroups[0]?.id ?? "");

  const current = useMemo(
    () => subgroups.find((s) => s.id === activeSub) ?? subgroups[0],
    [subgroups, activeSub],
  );

  if (!group) return <Navigate to="/admin-portal-x7k9/overview" replace />;

  const GroupIcon = group.icon;
  const showSubTabs = subgroups.length > 1;

  return (
    <div>
      {/* Hub header */}
      <div className="bg-gradient-to-br from-primary/10 via-card to-card border-b border-border px-4 md:px-6 py-5">
        <div className="max-w-7xl mx-auto flex items-center gap-3">
          <div className="size-11 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
            <GroupIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl md:text-2xl font-extrabold leading-tight" style={{ fontFamily: "serif" }}>
              {group.label}
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground">{group.description}</p>
          </div>
        </div>
      </div>

      <div className="px-4 md:px-6 pt-4 pb-10 max-w-7xl mx-auto">
        {/* Subgroup tabs */}
        {showSubTabs && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-muted/50 border border-border">
            {subgroups.map((s) => {
              const Active = activeSub === s.id;
              const SIcon = s.icon;
              return (
                <button
                  key={s.id}
                  onClick={() => setActiveSub(s.id)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 transition-all flex items-center justify-center gap-2 text-sm font-semibold",
                    Active
                      ? "bg-card text-primary shadow-sm border border-border"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <SIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{s.label}</span>
                  <span className="text-[10px] text-muted-foreground">{s.items.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Cards grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 mt-4">
          {(current?.items ?? []).map((it) => {
            const Icon = it.icon;
            const isSupport = it.to.endsWith("/support");
            return (
              <NavLink
                key={it.to}
                to={it.to}
                className="group text-left rounded-xl p-3 border border-border bg-card hover:border-primary/50 hover:shadow-sm transition-all relative overflow-hidden"
              >
                <div className="flex items-center gap-2">
                  <div className="size-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[13px] text-foreground leading-tight truncate" style={{ fontFamily: "serif" }}>
                      {it.label}
                    </h3>
                    {it.desc && (
                      <p className="text-[10px] text-muted-foreground leading-tight truncate">{it.desc}</p>
                    )}
                  </div>
                </div>
                {isSupport && supportUnread > 0 && (
                  <span className="absolute top-1.5 right-1.5 bg-destructive text-destructive-foreground rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                    {supportUnread > 9 ? "9+" : supportUnread}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AdminHub;
