import { useCallback, useEffect, useState } from 'react';
import {
  activeTransport,
  connectBluetooth,
  connectUSB,
  disconnectAll,
  getSavedDevice,
  printerCapabilities,
  writeRaw,
  type Transport,
} from '@/lib/printerConnection';
import { buildReceiptBytes, buildReceiptHtml, type PaperWidth, type ReceiptData } from '@/lib/thermalPrint';
import { printHtmlSilent } from '@/lib/browserPrint';
import { toast } from '@/hooks/use-toast';

const SETTINGS_KEY = 'printer_settings_v1';

export interface PrinterSettings {
  width: PaperWidth;
  autoOnConfirm: boolean;
  autoOnReady: boolean;
}

const defaults: PrinterSettings = { width: 80, autoOnConfirm: true, autoOnReady: false };

function loadSettings(): PrinterSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export const usePrinter = () => {
  const [settings, setSettings] = useState<PrinterSettings>(loadSettings);
  const [transport, setTransport] = useState<Transport>(activeTransport());
  const [deviceName, setDeviceName] = useState<string | null>(getSavedDevice()?.name ?? null);
  const caps = printerCapabilities();

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  const refresh = useCallback(() => {
    setTransport(activeTransport());
    setDeviceName(getSavedDevice()?.name ?? null);
  }, []);

  const connect = useCallback(
    async (kind: 'bluetooth' | 'usb') => {
      try {
        const { name } = kind === 'bluetooth' ? await connectBluetooth() : await connectUSB();
        toast({ title: 'Printer connected', description: name });
        refresh();
        return true;
      } catch (e: any) {
        toast({ title: 'Connection failed', description: e.message, variant: 'destructive' });
        return false;
      }
    },
    [refresh]
  );

  const disconnect = useCallback(async () => {
    await disconnectAll();
    refresh();
    toast({ title: 'Printer disconnected' });
  }, [refresh]);

  const print = useCallback(
    async (data: ReceiptData) => {
      const receipt = { ...data, width: data.width ?? settings.width };
      const t = activeTransport();
      if (t) {
        try {
          const bytes = buildReceiptBytes(receipt);
          await writeRaw(bytes);
          toast({ title: '🖨️ Receipt sent', description: `via ${t}` });
          return;
        } catch (e: any) {
          toast({
            title: 'Thermal print failed — using browser fallback',
            description: e.message,
            variant: 'destructive',
          });
        }
      }
      // Fallback
      try {
        const html = buildReceiptHtml(receipt);
        printHtmlSilent(html);
        toast({ title: '🖨️ Browser print opened' });
      } catch (e: any) {
        toast({ title: 'Print failed', description: e.message, variant: 'destructive' });
      }
    },
    [settings.width]
  );

  const updateSettings = useCallback((patch: Partial<PrinterSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  return {
    settings,
    updateSettings,
    transport,
    deviceName,
    capabilities: caps,
    connect,
    disconnect,
    print,
    isConnected: transport !== null,
  };
};
