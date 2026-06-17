// Minimal Web Bluetooth + Web USB type stubs for printerConnection.ts.
// Wrapped in `declare global` because tsconfig sets moduleDetection: "force",
// which would otherwise treat this file as a module and hide the types.

export {};

declare global {
  type BluetoothServiceUUID = string | number;
  type BluetoothCharacteristicUUID = string | number;

  interface BluetoothRemoteGATTCharacteristic {
    uuid: string;
    properties: { write?: boolean; writeWithoutResponse?: boolean };
    writeValue(value: BufferSource): Promise<void>;
    writeValueWithoutResponse?(value: BufferSource): Promise<void>;
    writeValueWithResponse?(value: BufferSource): Promise<void>;
  }

  interface BluetoothRemoteGATTService {
    uuid: string;
    getCharacteristics(): Promise<BluetoothRemoteGATTCharacteristic[]>;
    getCharacteristic(uuid: BluetoothCharacteristicUUID): Promise<BluetoothRemoteGATTCharacteristic>;
  }

  interface BluetoothRemoteGATTServer {
    connected: boolean;
    connect(): Promise<BluetoothRemoteGATTServer>;
    disconnect(): void;
    getPrimaryServices(): Promise<BluetoothRemoteGATTService[]>;
    getPrimaryService(uuid: BluetoothServiceUUID): Promise<BluetoothRemoteGATTService>;
  }

  interface BluetoothDevice {
    id: string;
    name?: string;
    gatt?: BluetoothRemoteGATTServer;
    addEventListener(type: string, listener: EventListener): void;
  }

  interface Bluetooth {
    requestDevice(options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ services?: BluetoothServiceUUID[]; namePrefix?: string }>;
      optionalServices?: BluetoothServiceUUID[];
    }): Promise<BluetoothDevice>;
  }

  interface USBDevice {
    productName?: string;
    manufacturerName?: string;
    serialNumber?: string;
    vendorId: number;
    productId: number;
    configuration: USBConfiguration | null;
    configurations: USBConfiguration[];
    open(): Promise<void>;
    close(): Promise<void>;
    selectConfiguration(value: number): Promise<void>;
    claimInterface(num: number): Promise<void>;
    releaseInterface(num: number): Promise<void>;
    transferOut(endpointNumber: number, data: BufferSource): Promise<{ status: string; bytesWritten: number }>;
  }

  interface USBConfiguration {
    configurationValue: number;
    interfaces: Array<{
      interfaceNumber: number;
      alternates: Array<{
        endpoints: Array<{ endpointNumber: number; direction: "in" | "out"; type: "bulk" | "interrupt" | "isochronous" }>;
      }>;
    }>;
  }

  interface USB {
    requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<USBDevice>;
  }

  interface Navigator {
    bluetooth?: Bluetooth;
    usb?: USB;
  }
}
