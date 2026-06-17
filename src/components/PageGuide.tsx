import { useState } from 'react';
import { ChevronDown, ChevronUp, HelpCircle, CheckCircle2, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export type GuideStep = {
  title: string;
  detail: string;
};

export type PageGuideProps = {
  title?: string;
  steps: GuideStep[];
  outcomes: string[];
  defaultOpen?: boolean;
  className?: string;
};

/**
 * PageGuide — প্রতিটা page-এর নিচে collapsible "কীভাবে use করবেন + কী হবে" সহায়ক।
 * Mobile-first, brand-themed, accessible। Owner কে সাহায্য করে — কোনো manual লাগবে না।
 */
export const PageGuide = ({
  title = 'এই page কীভাবে use করবেন?',
  steps,
  outcomes,
  defaultOpen = false,
  className,
}: PageGuideProps) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      className={cn(
        'mx-4 md:mx-6 my-6 rounded-2xl border border-border bg-card shadow-sm overflow-hidden',
        className
      )}
      aria-label="Page guide"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-secondary/50 transition-colors"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-sm font-bold text-foreground">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary">
            <HelpCircle className="h-4 w-4" />
          </span>
          {title}
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-5 pt-1 grid gap-5 md:grid-cols-2">
          {/* Steps */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              কীভাবে use করবেন
            </h4>
            <ol className="space-y-3">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-foreground">{s.title}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {s.detail}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Outcomes */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              এতে কী হবে
            </h4>
            <ul className="space-y-2">
              {outcomes.map((o, i) => (
                <li key={i} className="flex gap-2 text-sm text-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                  <span className="leading-relaxed">{o}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
};

export default PageGuide;
