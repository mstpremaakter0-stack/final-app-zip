import { useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Bluetooth, Usb, Printer, Wifi, WifiOff } from 'lucide-react';
import { usePrinter } from '@/hooks/usePrinter';

interface Props {
  trigger?: React.ReactNode;
  restaurantName?: string;
}

export const PrinterSettings = ({ trigger, restaurantName = 'Test Restaurant' }: Props) => {
  const {
    settings,
    updateSettings,
    transport,
    deviceName,
    capabilities,
    connect,
    disconnect,
    print,
    isConnected,
  } = usePrinter();
  const [open, setOpen] = useState(false);

  const testPrint = () =>
    print({
      restaurantName,
      tagline: 'Test receipt',
      address: '123 Test Street, Dhaka',
      phone: '+880 1700 000000',
      orderId: 'TEST01',
      tableNumber: 5,
      orderType: 'DINE-IN',
      customerName: 'Walk-in',
      staffName: 'Owner',
      createdAt: new Date(),
      items: [
        { name: 'Chicken Biryani', quantity: 2, price: 300 },
        { name: 'Borhani', quantity: 1, price: 80 },
      ],
      subtotal: 680,
      discount: 68,
      tip: 30,
      total: 642,
    });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="outline" className="gap-2">
            <Printer className="w-4 h-4" />
            Printer
            <span
              className={`w-2 h-2 rounded-full ${isConnected ? 'bg-primary' : 'bg-muted-foreground'}`}
              aria-label={isConnected ? 'connected' : 'not connected'}
            />
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Printer className="w-5 h-5" /> Thermal Printer
          </SheetTitle>
          <SheetDescription>
            Connect a Bluetooth or USB ESC/POS printer. Works best in Chrome / Edge / Android Chrome.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {isConnected ? (
                  <Wifi className="w-4 h-4 text-primary" />
                ) : (
                  <WifiOff className="w-4 h-4 text-muted-foreground" />
                )}
                <span className="font-semibold">
                  {isConnected ? `Connected · ${transport?.toUpperCase()}` : 'Not connected'}
                </span>
              </div>
              {isConnected && (
                <Button size="sm" variant="ghost" onClick={disconnect}>
                  Disconnect
                </Button>
              )}
            </div>
            {deviceName && <p className="text-xs text-muted-foreground mb-3">{deviceName}</p>}

            <div className="grid grid-cols-2 gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => connect('bluetooth')}
                disabled={!capabilities.bluetooth}
                className="gap-1"
              >
                <Bluetooth className="w-4 h-4" /> Bluetooth
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => connect('usb')}
                disabled={!capabilities.usb}
                className="gap-1"
              >
                <Usb className="w-4 h-4" /> USB
              </Button>
            </div>
            {!capabilities.bluetooth && !capabilities.usb && (
              <p className="text-xs text-destructive mt-2">
                This browser doesn't support Web Bluetooth or Web USB. Receipts will fall back to the browser's print
                dialog.
              </p>
            )}
          </Card>

          <Card className="p-4 space-y-3">
            <p className="font-semibold text-sm">Paper width</p>
            <div className="flex gap-2">
              {[58, 80].map((w) => (
                <Button
                  key={w}
                  size="sm"
                  variant={settings.width === w ? 'default' : 'outline'}
                  onClick={() => updateSettings({ width: w as 58 | 80 })}
                >
                  {w}mm
                </Button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Label htmlFor="auto-confirm" className="text-sm cursor-pointer">
                Auto-print when order is confirmed
              </Label>
              <Switch
                id="auto-confirm"
                checked={settings.autoOnConfirm}
                onCheckedChange={(v) => updateSettings({ autoOnConfirm: v })}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label htmlFor="auto-ready" className="text-sm cursor-pointer">
                Auto-print kitchen ticket when ready
              </Label>
              <Switch
                id="auto-ready"
                checked={settings.autoOnReady}
                onCheckedChange={(v) => updateSettings({ autoOnReady: v })}
              />
            </div>
          </Card>

          <Button onClick={testPrint} className="w-full">
            Print test receipt
          </Button>

          <Card className="p-3 text-xs text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground">Silent printing tip</p>
            <p>
              For 100% silent browser-fallback printing on a kiosk, launch Chrome with{' '}
              <code className="bg-muted px-1 rounded">--kiosk-printing</code>.
            </p>
            <p>
              Bluetooth & USB printing requires HTTPS and a Chromium-based browser. iOS Safari does not support these
              APIs.
            </p>
          </Card>
        </div>
      </SheetContent>
    </Sheet>
  );
};
