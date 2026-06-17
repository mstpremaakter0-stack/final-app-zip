import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  title: string;
  description?: string;
  right?: ReactNode;
  children?: ReactNode; // tabs or extra row
  className?: string;
}

/**
 * Shared sticky header for hub pages (Marketing, Menu, Stock, Finance, ...).
 * Keeps spacing/typography consistent across the app.
 */
export const HubHeader = ({ title, description, right, children, className }: Props) => (
  <div className={cn('border-b border-border bg-card', className)}>
    <div className="px-4 md:px-6 pt-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
      </div>
      {right}
    </div>
    {children && <div className="px-4 md:px-6 mt-4">{children}</div>}
  </div>
);
