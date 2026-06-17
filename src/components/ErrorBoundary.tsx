import { Component, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Phase 8 — Global Error Boundary
 * Catches render-time errors so the whole app doesn't blank out,
 * shows a friendly recovery UI, and silently logs to console
 * (and Supabase if a `client_errors` table exists).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  async componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error('[ErrorBoundary]', error, info.componentStack);

    // Best-effort remote log — silently ignored if table/policy missing
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await (supabase as any).from('client_errors').insert({
        message: error.message?.slice(0, 1000) ?? 'Unknown',
        stack: error.stack?.slice(0, 4000) ?? null,
        component_stack: info.componentStack?.slice(0, 4000) ?? null,
        url: typeof window !== 'undefined' ? window.location.href : null,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        user_id: user?.id ?? null,
      });
    } catch {
      // ignore — logging is best-effort
    }
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  reload = () => {
    if (typeof window !== 'undefined') {
      // Bust potential service-worker cache by adding a cache-bust param,
      // then do a true reload.
      const url = new URL(window.location.href);
      url.searchParams.set('_r', Date.now().toString());
      window.location.replace(url.toString());
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-extrabold">কিছু একটা সমস্যা হয়েছে</h1>
          <p className="text-sm text-muted-foreground">
            App এর এই অংশে error হয়েছে। আপনি retry করতে পারেন বা page reload করতে পারেন।
            সমস্যাটি automatic আমাদের কাছে log হয়ে গেছে।
          </p>
          {this.state.error?.message && (
            <p className="text-[11px] font-mono text-muted-foreground/70 break-all">
              {this.state.error.message}
            </p>
          )}
          <div className="flex gap-2 justify-center pt-2">
            <Button variant="outline" onClick={this.reset}>
              আবার চেষ্টা করুন
            </Button>
            <Button onClick={this.reload}>
              <RefreshCw className="w-4 h-4 mr-2" /> Reload
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
