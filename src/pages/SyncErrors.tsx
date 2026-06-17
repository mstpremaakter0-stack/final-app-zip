import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { listDeadJobs, removeDeadJob, retryDeadJob, DeadJob } from '@/lib/offlineQueue';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, RefreshCw, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

const REASON_LABEL: Record<DeadJob['reason'], string> = {
  max_retries: 'বারবার চেষ্টা করেও ব্যর্থ',
  stock_out: 'Stock শেষ',
  version_mismatch: 'পুরনো অ্যাপ ভার্সন',
  permanent_error: 'স্থায়ী ত্রুটি',
};

const KIND_LABEL: Record<string, string> = {
  customer_order: 'টেবিল অর্ডার',
  pos_sale: 'POS বিক্রি',
  online_order: 'অনলাইন অর্ডার',
};

const SyncErrors = () => {
  const nav = useNavigate();
  const { flush } = useOfflineSync();
  const [jobs, setJobs] = useState<DeadJob[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setJobs(await listDeadJobs());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRetry = async (j: DeadJob) => {
    await retryDeadJob(j.client_uuid);
    toast({ title: 'আবার চেষ্টা করা হচ্ছে…' });
    await flush();
    await load();
  };

  const onDiscard = async (j: DeadJob) => {
    if (!confirm('এই অর্ডারটি স্থায়ীভাবে মুছে ফেলা হবে। নিশ্চিত?')) return;
    await removeDeadJob(j.client_uuid);
    await load();
  };

  return (
    <div className="min-h-screen bg-background p-4 pb-20">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-4">
          <Button variant="ghost" size="icon" onClick={() => nav(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-semibold">Sync Errors</h1>
          <Badge variant="secondary" className="ml-auto">{jobs.length}</Badge>
        </div>

        {loading ? (
          <div className="text-center text-muted-foreground py-12">লোড হচ্ছে…</div>
        ) : jobs.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground">
            <div className="text-2xl mb-2">✅</div>
            কোনো ব্যর্থ sync নেই।
          </Card>
        ) : (
          <div className="space-y-3">
            {jobs.map((j) => (
              <Card key={j.client_uuid} className="p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-orange-500 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{KIND_LABEL[j.kind] || j.kind}</span>
                      <Badge variant="outline" className="text-xs">{REASON_LABEL[j.reason]}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      ID: {j.client_uuid.slice(0, 8)} · {new Date(j.died_at).toLocaleString('bn-BD')}
                    </div>
                    {j.last_error && (
                      <div className="text-xs text-destructive mt-2 break-words">
                        {j.last_error}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button size="sm" variant="outline" onClick={() => onRetry(j)} className="flex-1">
                    <RefreshCw className="h-4 w-4 mr-1" /> Retry
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDiscard(j)} className="flex-1 text-destructive">
                    <Trash2 className="h-4 w-4 mr-1" /> Discard
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SyncErrors;
