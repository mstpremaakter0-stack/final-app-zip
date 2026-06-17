import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminEmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  colorClass?: string;
  bgClass?: string;
  children?: React.ReactNode;
  className?: string;
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  colorClass = "text-primary",
  bgClass = "bg-primary/10",
  children,
  className,
}: AdminEmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-16 px-4 animate-admin-scale-in", className)}>
      <div className="relative mb-6">
        <span
          className={cn("absolute inset-0 rounded-full animate-admin-pulse-ring", bgClass)}
          style={{ opacity: 0.3 }}
        />
        <span
          className={cn("absolute inset-0 rounded-full animate-admin-pulse-ring", bgClass)}
          style={{ opacity: 0.15, animationDelay: "0.7s" }}
        />
        <div className={cn("relative w-20 h-20 rounded-full flex items-center justify-center animate-admin-float", bgClass)}>
          <Icon className={cn("w-9 h-9", colorClass)} strokeWidth={1.5} />
        </div>
      </div>
      <h3 className="text-base font-bold mb-1.5 text-center">{title}</h3>
      <p className="text-sm text-muted-foreground text-center max-w-xs leading-relaxed">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
