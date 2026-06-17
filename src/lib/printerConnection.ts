/**
 * Browser-side thermal printer connection.
 * Supports Web Bluetooth (Chrome/Edge/Android) and Web USB (Chromium desktop).
 * Zero cost — talks directly to the printer, no server.
 *
 * Note: Both APIs require a user-gesture click to call requestDevice().
 */

// Local aliases — Web Bluetooth / Web USB types are not in lib.dom by default.
type BluetoothServiceUUID = string | number;
type BluetoothDevice = any;
type BluetoothRemoteGATTCharacteristic = any;
type USBDevice = any;

// Common ESC/POS Bluetooth GATT service UUIDs used by generic 58/80mm printers
const BT_SERVICE_UUIDS: BluetoothServiceUUID[] = [
  '000018f0-0000-1000-8000-00805f9b34fb', // most generic ESC/POS
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip / common BLE serial
];

// Common write-characteristic UUIDs
const BT_WRITE_UUIDS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
];

const SAVED_KEY = 'thermal_printer_saved';

export type Transport = 'bluetooth' | 'usb' | null;

export interface SavedDevice {
  transport: Transport;
  name: string;
}

export const printerCapabilities = () => ({
  bluetooth: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
  usb: typeof navigator !== 'undefined' && 'usb' in navigator,
});

export function getSavedDevice(): SavedDevice | null {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return raw ? (JSON.parse(raw) as SavedDevice) : null;
  } catch {
    return null;
  }
}

function setSavedDevice(d: SavedDevice | null) {
  if (!d) localStorage.removeItem(SAVED_KEY);
  else localStorage.setItem(SAVED_KEY, JSON.stringify(d));
}

// ----- Bluetooth -----

let btCache: { device: BluetoothDevice; characteristic: BluetoothRemoteGATTCharacteristic } | null = null;

export async function connectBluetooth(): Promise<{ name: string }> {
  if (!('bluetooth' in navigator)) throw new Error('Web Bluetooth not supported by this browser');

  const device = await (navigator as any).bluetooth.requestDevice({
    filters: BT_SERVICE_UUIDS.map((s) => ({ services: [s] })),
    optionalServices: BT_SERVICE_UUIDS,
  });
  const server = await device.gatt!.connect();

  let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  for (const su of BT_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(su);
      const chars = await service.getCharacteristics();
      const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (writable) {
        characteristic = writable;
        break;
      }
      for (const wu of BT_WRITE_UUIDS) {
        try {
          const c = await service.getCharacteristic(wu);
          if (c) {
            characteristic = c;
            break;
          }
        } catch {
          /* keep looking */
        }
      }
      if (characteristic) break;
    } catch {
      /* try next service */
    }
  }
  if (!characteristic) throw new Error('No writable characteristic found on this Bluetooth printer');

  btCache = { device, characteristic };
  setSavedDevice({ transport: 'bluetooth', name: device.name ?? 'Bluetooth Printer' });
  device.addEventListener('gattserverdisconnected', () => {
    btCache = null;
  });
  return { name: device.name ?? 'Bluetooth Printer' };
}

async function ensureBluetoothConnected(): Promise<BluetoothRemoteGATTCharacteristic> {
  if (btCache && btCache.device.gatt?.connected) return btCache.characteristic;
  // Cannot silently re-pair without user gesture; ask caller to reconnect
  throw new Error('Bluetooth printer not connected. Click Connect Printer first.');
}

async function writeBluetooth(bytes: Uint8Array) {
  const ch = await ensureBluetoothConnected();
  // chunk to 100 bytes (safe for most BLE MTUs)
  const CHUNK = 100;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.slice(i, i + CHUNK);
    if (ch.properties.writeWithoutResponse) {
      await (ch as any).writeValueWithoutResponse(slice);
    } else {
      await ch.writeValue(slice);
    }
    // brief pause to let printer buffer
    await new Promise((r) => setTimeout(r, 20));
  }
}

// ----- USB -----

let usbCache: { device: USBDevice; endpointOut: number; interfaceNum: number } | null = null;

export async function connectUSB(): Promise<{ name: string }> {
  if (!('usb' in navigator)) throw new Error('Web USB not supported by this browser');
  const device: USBDevice = await (navigator as any).usb.requestDevice({ filters: [] });
  await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);

  // Find first interface with a bulk OUT endpoint
  let endpointOut = -1;
  let interfaceNum = -1;
  for (const iface of device.configuration!.interfaces) {
    for (const alt of iface.alternates) {
      const out = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
      if (out) {
        endpointOut = out.endpointNumber;
        interfaceNum = iface.interfaceNumber;
        break;
      }
    }
    if (endpointOut !== -1) break;
  }
  if (endpointOut === -1) throw new Error('No bulk OUT endpoint found on USB device');

  await device.claimInterface(interfaceNum);
  usbCache = { device, endpointOut, interfaceNum };
  setSavedDevice({ transport: 'usb', name: device.productName ?? 'USB Printer' });
  return { name: device.productName ?? 'USB Printer' };
}

async function writeUSB(bytes: Uint8Array) {
  if (!usbCache) throw new Error('USB printer not connected. Click Connect Printer first.');
  await usbCache.device.transferOut(usbCache.endpointOut, bytes as unknown as BufferSource);
}

// ----- Public API -----

export function activeTransport(): Transport {
  if (btCache?.device.gatt?.connected) return 'bluetooth';
  if (usbCache) return 'usb';
  return null;
}

export async function writeRaw(bytes: Uint8Array): Promise<Transport> {
  const t = activeTransport();
  if (t === 'bluetooth') {
    await writeBluetooth(bytes);
    return 'bluetooth';
  }
  if (t === 'usb') {
    await writeUSB(bytes);
    return 'usb';
  }
  throw new Error('No printer connected');
}

export async function disconnectAll() {
  try {
    if (btCache?.device.gatt?.connected) btCache.device.gatt.disconnect();
  } catch {}
  btCache = null;
  try {
    if (usbCache) {
      await usbCache.device.releaseInterface(usbCache.interfaceNum);
      await usbCache.device.close();
    }
  } catch {}
  usbCache = null;
  setSavedDevice(null);
}
