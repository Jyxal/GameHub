import { describe, expect, it } from 'vitest';
import { diffDevices } from '../../electron/main/device-hub/events/diff.ts';
import type { DeviceInfo, ScannedDevice } from '../../src/shared/device-hub/types.ts';

const NOW = 1_000_000;

function makeDevice(overrides: Partial<DeviceInfo> = {}): DeviceInfo {
  return {
    id: 'dev-00000001',
    brand: null,
    brandConfidence: 'unknown',
    model: null,
    displayName: 'Test Mouse',
    manufacturer: null,
    vendorId: null,
    productId: null,
    serialNumber: null,
    category: 'mouse',
    connectionType: 'wired-usb',
    connectionStatus: 'connected',
    battery: null,
    providerId: 'generic',
    hardwareInfo: {},
    firstSeen: NOW,
    lastUpdated: NOW,
    lastSeenConnected: NOW,
    ...overrides,
  };
}

function makeScanned(overrides: Partial<ScannedDevice> = {}): ScannedDevice {
  return {
    id: 'dev-00000001',
    brand: null,
    brandConfidence: 'unknown',
    model: null,
    displayName: 'Test Mouse',
    manufacturer: null,
    vendorId: null,
    productId: null,
    serialNumber: null,
    category: 'mouse',
    connectionType: 'wired-usb',
    connectionStatus: 'connected',
    providerId: 'generic',
    hardwareInfo: {},
    ...overrides,
  };
}

describe('diffDevices initial scan', () => {
  it('adds all scanned devices with no events', () => {
    const prev = new Map<string, DeviceInfo>();
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'connected' })];
    const result = diffDevices(prev, scanned, { initial: true, known: new Set(), now: NOW });

    expect(result.events).toEqual([]);
    expect(result.devices.size).toBe(1);
    const device = result.devices.get('dev-00000001');
    expect(device?.id).toBe('dev-00000001');
    expect(device?.firstSeen).toBe(NOW);
    expect(device?.lastUpdated).toBe(NOW);
    expect(device?.connectionStatus).toBe('connected');
    expect(device?.battery).toBeNull();
  });

  it('generates no events even when known devices disappear', () => {
    const prevDevice = makeDevice({
      id: 'dev-00000001',
      connectionStatus: 'connected',
      battery: { percentage: 50, level: 'medium', isCharging: false, lastUpdated: NOW - 1000, dataAvailable: true, source: 'test' },
    });
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned: ScannedDevice[] = [];
    const result = diffDevices(prev, scanned, { initial: true, known: new Set(), now: NOW });

    expect(result.events).toEqual([]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('disconnected');
    expect(device?.battery?.stale).toBe(true);
  });
});

describe('diffDevices new device', () => {
  it('emits "new" for connected device not in known set', () => {
    const prev = new Map<string, DeviceInfo>();
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'connected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([{ type: 'new', deviceId: 'dev-00000001' }]);
  });

  it('emits "connected" for connected device already in known set', () => {
    const prev = new Map<string, DeviceInfo>();
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'connected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(['dev-00000001']), now: NOW });

    expect(result.events).toEqual([{ type: 'connected', deviceId: 'dev-00000001' }]);
  });

  it('emits no event for new disconnected device', () => {
    const prev = new Map<string, DeviceInfo>();
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'disconnected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([]);
    const device = result.devices.get('dev-00000001');
    expect(device?.battery).toBeNull();
  });
});

describe('diffDevices device removed from scan', () => {
  it('emits "disconnected" and marks battery stale when connected device vanishes', () => {
    const prevDevice = makeDevice({
  id: 'dev-00000001',
  connectionStatus: 'connected',
  battery: {
    percentage: 50,
    level: 'medium',
    isCharging: false,
    lastUpdated: NOW - 1000,
    dataAvailable: true,
    source: 'test',
  },
});
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned: ScannedDevice[] = [];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([{ type: 'disconnected', deviceId: 'dev-00000001' }]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('disconnected');
    expect(device?.battery?.stale).toBe(true);
  });

  it('generates no event when already-disconnected device vanishes', () => {
    const prevDevice = makeDevice({ id: 'dev-00000001', connectionStatus: 'disconnected' });
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned: ScannedDevice[] = [];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('disconnected');
  });
});

describe('diffDevices status change', () => {
  it('emits "disconnected" when connected device becomes disconnected', () => {
    const prevDevice = makeDevice({
  id: 'dev-00000001',
  connectionStatus: 'connected',
  battery: {
    percentage: 50,
    level: 'medium',
    isCharging: false,
    lastUpdated: NOW - 1000,
    dataAvailable: true,
    source: 'test',
  },
});
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'disconnected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([{ type: 'disconnected', deviceId: 'dev-00000001' }]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('disconnected');
    expect(device?.battery?.stale).toBe(true);
  });

  it('emits "reconnected" when disconnected device becomes connected', () => {
    const prevDevice = makeDevice({ id: 'dev-00000001', connectionStatus: 'disconnected' });
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'connected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW });

    expect(result.events).toEqual([{ type: 'reconnected', deviceId: 'dev-00000001' }]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('connected');
    expect(device?.lastSeenConnected).toBe(NOW);
  });

  it('emits no event when connected device stays connected', () => {
    const prevDevice = makeDevice({ id: 'dev-00000001', connectionStatus: 'connected' });
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'connected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW + 100 });

    expect(result.events).toEqual([]);
    const device = result.devices.get('dev-00000001');
    expect(device?.connectionStatus).toBe('connected');
    expect(device?.lastSeenConnected).toBe(NOW + 100);
  });

  it('emits no event when disconnected device stays disconnected', () => {
    const prevDevice = makeDevice({ id: 'dev-00000001', connectionStatus: 'disconnected' });
    const prev = new Map([['dev-00000001', prevDevice]]);
    const scanned = [makeScanned({ id: 'dev-00000001', connectionStatus: 'disconnected' })];
    const result = diffDevices(prev, scanned, { initial: false, known: new Set(), now: NOW + 100 });

   expect(result.events).toEqual([]);
  });
});


