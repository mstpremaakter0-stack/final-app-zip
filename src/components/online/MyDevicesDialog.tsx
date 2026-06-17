import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Smartphone, Monitor, Trash2, Shield, Clock } from 'lucide-react';
import { useMyDevices, useRemoveDevice, getCurrentDeviceFingerprint } from '@/hooks/useDeviceTracking';
import { toast } from 'sonner';

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'এখনই';
  if (m < 60) return `${m} মিনিট আগে`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ঘন্টা আগে`;
  const d = Math.floor(h / 24);
  return `${d} দিন আগে`;
}

export function MyDevicesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: devices = [], isLoading } = useMyDevices();
  const remove = useRemoveDevice();
  const currentFp = getCurrentDeviceFingerprint();
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleRemove = async (id: string, isCurrent: boolean) => {
    if (isCurrent) {
      toast.error('বর্তমান device মুছতে পারবেন না — আগে লগ আউট করুন');
      return;
    }
    if (!confirm('এই device টি মুছবেন? এই device পরে আবার login করলে আবার যোগ হবে।')) return;
    setRemovingId(id);
    try {
      await remove.mutateAsync(id);
      toast.success('Device মুছে গেছে');
    } catch (e: any) {
      toast.error(e.message || 'মুছতে পারিনি');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" /> আমার Devices
          </DialogTitle>
        </DialogHeader>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 mb-3">
          আপনার account এ যত device থেকে login করা হয়েছে সব এখানে দেখাবে। অজানা device দেখলে সেটা মুছে দিন।
        </div>

        {isLoading ? (
          <p className="text-center text-sm text-muted-foreground py-6">লোড হচ্ছে...</p>
        ) : devices.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-6">কোনো device নেই</p>
        ) : (
          <div className="space-y-2">
            {devices.map((d) => {
              const isCurrent = d.device_fingerprint === currentFp;
              const isMobile = (d.platform || '').match(/iOS|Android/i);
              return (
                <div
                  key={d.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border ${
                    isCurrent ? 'bg-green-50 border-green-200' : 'bg-card border-border'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      isCurrent ? 'bg-green-100 text-green-700' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {isMobile ? <Smartphone className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm truncate">{d.device_name || 'Unknown device'}</p>
                      {isCurrent && (
                        <span className="text-[10px] font-bold text-green-700 bg-green-200 rounded-full px-2 py-0.5">
                          এখন
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" /> {timeAgo(d.last_seen_at)}
                      {d.ip_address && <span>· IP: {d.ip_address}</span>}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      প্রথম: {new Date(d.first_seen_at).toLocaleDateString('bn-BD')}
                    </p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleRemove(d.id, isCurrent)}
                    disabled={removingId === d.id || isCurrent}
                    className="h-8 w-8 text-destructive disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
