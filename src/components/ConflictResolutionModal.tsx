import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ConflictField = {
  key: string;
  label: string;
  type?: 'text' | 'number';
};

type Row = Record<string, any>;

type Props<T extends Row = Row> = {
  open: boolean;
  serverRow: T;
  clientRow: T;
  fields: ConflictField[];
  onResolve: (merged: Partial<T>, newExpectedUpdatedAt: string) => Promise<void> | void;
  onTakeServer: () => void;
  onCancel: () => void;
};

/**
 * Three-column conflict resolver. Preserves the user's typed input — the
 * merged column is editable and prefilled with their values. Per-field
 * "← Take server" pulls the server value into the merged column.
 */
export const ConflictResolutionModal = <T extends Row = Row>({
  open,
  serverRow,
  clientRow,
  fields,
  onResolve,
  onTakeServer,
  onCancel,
}: Props<T>) => {
  const initial = useMemo(() => {
    const m: Row = {};
    for (const f of fields) m[f.key] = clientRow?.[f.key] ?? serverRow?.[f.key] ?? '';
    return m;
  }, [serverRow, clientRow, fields]);

  const [merged, setMerged] = useState<Row>(initial);
  const [saving, setSaving] = useState(false);

  const isDiff = (k: string) => String(serverRow?.[k] ?? '') !== String(clientRow?.[k] ?? '');

  const pullServer = (k: string) => setMerged((m) => ({ ...m, [k]: serverRow?.[k] ?? '' }));

  const submit = async (which: 'merged' | 'mine') => {
    setSaving(true);
    try {
      const payload = which === 'mine' ? clientRow : (merged as T);
      await onResolve(payload as Partial<T>, serverRow.updated_at as string);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            <DialogTitle>Conflict — অন্য কেউ এই data পরিবর্তন করেছেন</DialogTitle>
          </div>
          <DialogDescription>
            আপনার লেখা কিছুই হারায়নি। নিচে server-এর version আর আপনার পরিবর্তন পাশাপাশি দেখুন।
            যেকোনো ফিল্ড edit করতে পারবেন, তারপর Save merged চাপুন।
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-2">
          {/* Server */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-600">Server version</div>
            {fields.map((f) => (
              <div key={f.key}>
                <Label className="text-xs text-muted-foreground">{f.label}</Label>
                <div className={cn(
                  'text-sm p-2 rounded border bg-muted/50 min-h-[36px] break-words',
                  isDiff(f.key) && 'border-amber-400 bg-amber-50 dark:bg-amber-950/30',
                )}>
                  {String(serverRow?.[f.key] ?? '—')}
                </div>
              </div>
            ))}
          </div>

          {/* Yours */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-green-600">Your changes</div>
            {fields.map((f) => (
              <div key={f.key}>
                <Label className="text-xs text-muted-foreground">{f.label}</Label>
                <div className={cn(
                  'text-sm p-2 rounded border bg-muted/50 min-h-[36px] break-words',
                  isDiff(f.key) && 'border-green-400 bg-green-50 dark:bg-green-950/30',
                )}>
                  {String(clientRow?.[f.key] ?? '—')}
                </div>
              </div>
            ))}
          </div>

          {/* Merged */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-primary">Merged (editable)</div>
            {fields.map((f) => (
              <div key={f.key}>
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">{f.label}</Label>
                  {isDiff(f.key) && (
                    <button
                      type="button"
                      onClick={() => pullServer(f.key)}
                      className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5"
                      title="Use server value"
                    >
                      <ArrowLeft className="h-3 w-3" /> server
                    </button>
                  )}
                </div>
                <Input
                  type={f.type === 'number' ? 'number' : 'text'}
                  value={merged[f.key] ?? ''}
                  onChange={(e) => setMerged({ ...merged, [f.key]: e.target.value })}
                />
              </div>
            ))}
          </div>
        </div>

        <DialogFooter className="gap-2 flex-wrap">
          <Button variant="ghost" onClick={onTakeServer} disabled={saving}>
            Take server (discard mine)
          </Button>
          <Button variant="outline" onClick={() => submit('mine')} disabled={saving}>
            Keep mine (overwrite)
          </Button>
          <Button onClick={() => submit('merged')} disabled={saving}>
            {saving ? 'Saving…' : 'Save merged'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConflictResolutionModal;
