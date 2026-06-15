/// <reference types="jest" />

const storage = new Map<string, string>();
const mockGetItem = jest.fn((key: string) => Promise.resolve(storage.get(key) ?? null));
const mockSetItem = jest.fn((key: string, value: string) => {
  storage.set(key, value);
  return Promise.resolve();
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: mockGetItem,
  setItem: mockSetItem,
}));

const mockRegisterTaskAsync = jest.fn();
const mockUnregisterTaskAsync = jest.fn();
const mockGetStatusAsync = jest.fn();

jest.mock('expo-background-task', () => ({
  registerTaskAsync: mockRegisterTaskAsync,
  unregisterTaskAsync: mockUnregisterTaskAsync,
  getStatusAsync: mockGetStatusAsync,
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));

let definedTask: (() => Promise<number>) | null = null;
const mockDefineTask = jest.fn((_taskName: string, executor: () => Promise<number>) => {
  definedTask = executor;
});
const mockIsTaskDefined = jest.fn(() => false);
const mockIsTaskRegisteredAsync = jest.fn();
const mockIsAvailableAsync = jest.fn();

jest.mock('expo-task-manager', () => ({
  defineTask: mockDefineTask,
  isTaskDefined: mockIsTaskDefined,
  isTaskRegisteredAsync: mockIsTaskRegisteredAsync,
  isAvailableAsync: mockIsAvailableAsync,
}));

const mockLoadLibreCredentials = jest.fn();
jest.mock('../src/libreSecureStore', () => ({
  loadLibreCredentials: mockLoadLibreCredentials,
}));

const mockLoginToLibreLinkUp = jest.fn();
jest.mock('../src/libreLink', () => ({
  loginToLibreLinkUp: mockLoginToLibreLinkUp,
}));

const mockGetPlatformGlucosePermissionStatus = jest.fn();
const mockWritePlatformGlucoseSample = jest.fn();
const mockReadRecentPlatformGlucoseSamples = jest.fn();
jest.mock('../src/platformHealth', () => ({
  getPlatformGlucosePermissionStatus: mockGetPlatformGlucosePermissionStatus,
  writePlatformGlucoseSample: mockWritePlatformGlucoseSample,
  readRecentPlatformGlucoseSamples: mockReadRecentPlatformGlucoseSamples,
}));

import {
  BACKGROUND_SYNC_TASK_NAME,
  configureBackgroundSync,
  isBackgroundSyncDelayed,
  loadBackgroundSyncStatus,
} from '../src/backgroundSync';

describe('background sync', () => {
  beforeEach(() => {
    storage.clear();
    jest.clearAllMocks();
    mockGetStatusAsync.mockResolvedValue(2);
    mockIsAvailableAsync.mockResolvedValue(true);
    mockIsTaskRegisteredAsync.mockResolvedValue(false);
  });

  it('defines the background task at module load', () => {
    expect(definedTask).toEqual(expect.any(Function));
  });

  it('registers best-effort background sync with a minimum 15 minute interval', async () => {
    const status = await configureBackgroundSync({ enabled: true, intervalMinutes: 5 });

    expect(mockRegisterTaskAsync).toHaveBeenCalledWith(BACKGROUND_SYNC_TASK_NAME, { minimumInterval: 15 });
    expect(status.registered).toBe(true);
    expect(status.lastMessage).toContain('every 5 minutes');
  });

  it('unregisters the background task when auto sync is paused', async () => {
    mockIsTaskRegisteredAsync.mockResolvedValue(true);

    const status = await configureBackgroundSync({ enabled: false, intervalMinutes: 60 });

    expect(mockUnregisterTaskAsync).toHaveBeenCalledWith(BACKGROUND_SYNC_TASK_NAME);
    expect(status.registered).toBe(false);
    expect(status.lastMessage).toBe('Background sync is paused.');
  });

  it('detects delayed background sync conservatively', () => {
    const lastSuccessAt = new Date('2026-06-14T10:00:00.000Z').toISOString();

    expect(isBackgroundSyncDelayed(lastSuccessAt, 60, new Date('2026-06-14T11:30:00.000Z').getTime())).toBe(false);
    expect(isBackgroundSyncDelayed(lastSuccessAt, 60, new Date('2026-06-14T12:01:00.000Z').getTime())).toBe(true);
  });

  it('runs the background task and writes the current live glucose reading', async () => {
    await configureBackgroundSync({ enabled: true, intervalMinutes: 60 });
    mockLoadLibreCredentials.mockResolvedValue({ email: 'person@example.com', password: 'secret' });
    mockGetPlatformGlucosePermissionStatus.mockResolvedValue({ canRead: true, canWrite: true });
    mockLoginToLibreLinkUp.mockResolvedValue({
      currentReading: {
        valueMgDl: 132,
        timestamp: '2026-06-14T14:47:30.000Z',
        trend: 'Flat',
        isHigh: false,
        isLow: false,
        source: 'current',
      },
    });
    mockReadRecentPlatformGlucoseSamples.mockResolvedValue({ records: [{ id: 'health-1' }] });

    await expect(definedTask?.()).resolves.toBe(1);

    expect(mockLoginToLibreLinkUp).toHaveBeenCalledWith('person@example.com', 'secret');
    expect(mockWritePlatformGlucoseSample).toHaveBeenCalledWith(132, '2026-06-14T14:47:30.000Z');
    const status = await loadBackgroundSyncStatus();
    expect(status.lastSuccessAt).toBeTruthy();
    expect(status.lastMessage).toContain('Background synced and verified 132 mg/dL');
  });
});
