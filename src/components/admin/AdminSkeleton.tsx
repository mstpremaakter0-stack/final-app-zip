import { cn } from "@/lib/utils";

function Bone({ className }: { className?: string }) {
  return <div className={cn("rounded animate-admin-shimmer", className)} />;
}

export function SkeletonStatGrid({
  count = 5,
  cols = "lg:grid-cols-5",
}: {
  count?: number;
  cols?: string;
}) {
  return (
    <div className={cn("grid grid-cols-2 md:grid-cols-3 gap-3", cols)}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border bg-card p-4 space-y-2 animate-admin-scale-in"
          style={{ animationDelay: `${i * 0.06}s` }}
        >
          <Bone className="w-6 h-6" />
          <Bone className="w-3/4 h-3 mt-1" />
          <Bone className="w-1/2 h-6 mt-1" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border bg-card p-4 flex items-center gap-3 animate-admin-scale-in"
          style={{ animationDelay: `${i * 0.07}s` }}
        >
          <Bone className="w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Bone className="w-1/3 h-4" />
            <Bone className="w-1/2 h-3" />
          </div>
          <Bone className="w-20 h-8 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTableRows({
  rows = 5,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-t border-border">
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="p-3">
              <Bone className={cn("h-4", j === 0 ? "w-3/4" : "w-1/2")} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-xl border bg-card p-5 space-y-3 animate-admin-scale-in", className)}>
      <Bone className="w-1/3 h-5" />
      <Bone className="w-full h-3" />
      <Bone className="w-4/5 h-3" />
      <Bone className="w-2/3 h-3" />
    </div>
  );
}

export function SkeletonPageHeader() {
  return (
    <div className="mb-6 space-y-2">
      <Bone className="w-48 h-8 rounded" />
      <Bone className="w-64 h-4 rounded" />
    </div>
  );
}
