import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { loadLibreCredentials } from './libreSecureStore';
import { loginToLibreLinkUp } from './libreLink';
import {
  getPlatformGlucosePermissionStatus,
  readRecentPlatformGlucoseSamples,
  writePlatformGlucoseSample,
} from './platformHealth';

export const BACKGROUND_SYNC_TASK_NAME = 'open-glucose-bridge-sync.background-libre-sync';

const settingsKey = 'open-glucose-bridge-sync.background.settings.v1';
const statusKey = 'open-glucose-bridge-sync.background.status.v1';

export type BackgroundSyncSettings = {
  enabled: boolean;
  intervalMinutes: number;
};

export type BackgroundSyncStatus = {
  available: boolean;
  registered: boolean;
  lastAttemptAt: string;
  lastSuccessAt: string;
  lastMessage: string;
};

const defaultStatus: BackgroundSyncStatus = {
  available: false,
  registered: false,
  lastAttemptAt: '',
  lastSuccessAt: '',
  lastMessage: 'Background sync has not run yet.',
};

if (!TaskManager.isTaskDefined(BACKGROUND_SYNC_TASK_NAME)) {
  TaskManager.defineTask(BACKGROUND_SYNC_TASK_NAME, async () => {
    try {
      const settings = await loadBackgroundSyncSettings();
      if (!settings.enabled) {
        await saveBackgroundSyncStatus({ lastMessage: 'Background sync is paused.' });
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      const credentials = await loadLibreCredentials();
      if (!credentials) {
        await saveBackgroundSyncStatus({
          lastAttemptAt: new Date().toISOString(),
          lastMessage: 'Background sync needs saved LibreLinkUp credentials.',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }

      const permission = await getPlatformGlucosePermissionStatus();
      if (!permission.canWrite) {
        await saveBackgroundSyncStatus({
          lastAttemptAt: new Date().toISOString(),
          lastMessage: 'Background sync needs health glucose write permission.',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }

      const result = await loginToLibreLinkUp(credentials.email, credentials.password);
      const reading = result.currentReading;
      if (!reading) {
        await saveBackgroundSyncStatus({
          lastAttemptAt: new Date().toISOString(),
          lastMessage: 'LibreLinkUp returned no current glucose reading in background.',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }

      const sampleTime = new Date(reading.timestamp);
      if (!Number.isFinite(sampleTime.getTime())) {
        await saveBackgroundSyncStatus({
          lastAttemptAt: new Date().toISOString(),
          lastMessage: 'LibreLinkUp returned an invalid timestamp in background.',
        });
        return BackgroundTask.BackgroundTaskResult.Failed;
      }

      await writePlatformGlucoseSample(reading.valueMgDl, sampleTime.toISOString());

      const startTime = new Date(sampleTime.getTime() - 10 * 60 * 1000).toISOString();
      const endTime = new Date(sampleTime.getTime() + 60 * 1000).toISOString();
      const recent = await readRecentPlatformGlucoseSamples(startTime, endTime);
      const records = Array.isArray((recent as { records?: unknown[] }).records) ? (recent as { records: unknown[] }).records : [];
      const now = new Date().toISOString();

      await saveBackgroundSyncStatus({
        lastAttemptAt: now,
        lastSuccessAt: now,
        lastMessage:
          records.length > 0
            ? `Background synced and verified ${reading.valueMgDl} mg/dL.`
            : `Background synced ${reading.valueMgDl} mg/dL. Read-back returned no recent records.`,
      });

      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      await saveBackgroundSyncStatus({
        lastAttemptAt: new Date().toISOString(),
        lastMessage: error instanceof Error ? error.message : 'Background sync failed.',
      });
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function configureBackgroundSync(settings: BackgroundSyncSettings): Promise<BackgroundSyncStatus> {
  await AsyncStorage.setItem(settingsKey, JSON.stringify(settings));
  const available = await isBackgroundSyncAvailable();

  if (!settings.enabled) {
    await unregisterIfRegistered();
    await saveBackgroundSyncStatus({ available, registered: false, lastMessage: 'Background sync is paused.' });
    return loadBackgroundSyncStatus();
  }

  if (!available) {
    await saveBackgroundSyncStatus({
      available,
      registered: false,
      lastMessage: 'Background tasks are not available on this device/build.',
    });
    return loadBackgroundSyncStatus();
  }

  await BackgroundTask.registerTaskAsync(BACKGROUND_SYNC_TASK_NAME, {
    minimumInterval: Math.max(15, settings.intervalMinutes),
  });

  await saveBackgroundSyncStatus({
    available,
    registered: true,
    lastMessage: `Background sync registered as best-effort every ${settings.intervalMinutes} minutes.`,
  });
  return loadBackgroundSyncStatus();
}

export async function loadBackgroundSyncStatus(): Promise<BackgroundSyncStatus> {
  const raw = await AsyncStorage.getItem(statusKey);
  if (!raw) {
    return defaultStatus;
  }

  try {
    return { ...defaultStatus, ...(JSON.parse(raw) as Partial<BackgroundSyncStatus>) };
  } catch {
    return defaultStatus;
  }
}

export async function loadBackgroundSyncSettings(): Promise<BackgroundSyncSettings> {
  const raw = await AsyncStorage.getItem(settingsKey);
  if (!raw) {
    return { enabled: false, intervalMinutes: 60 };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<BackgroundSyncSettings>;
    return {
      enabled: parsed.enabled === true,
      intervalMinutes: typeof parsed.intervalMinutes === 'number' ? parsed.intervalMinutes : 60,
    };
  } catch {
    return { enabled: false, intervalMinutes: 60 };
  }
}

export function isBackgroundSyncDelayed(lastSuccessAt: string, intervalMinutes: number, now = Date.now()): boolean {
  if (!lastSuccessAt) {
    return false;
  }

  const lastSuccessTime = new Date(lastSuccessAt).getTime();
  if (!Number.isFinite(lastSuccessTime)) {
    return false;
  }

  return now - lastSuccessTime > Math.max(2 * intervalMinutes * 60 * 1000, 90 * 60 * 1000);
}

async function isBackgroundSyncAvailable(): Promise<boolean> {
  const [taskManagerAvailable, backgroundStatus] = await Promise.all([
    TaskManager.isAvailableAsync(),
    BackgroundTask.getStatusAsync(),
  ]);
  return taskManagerAvailable && backgroundStatus === BackgroundTask.BackgroundTaskStatus.Available;
}

async function unregisterIfRegistered(): Promise<void> {
  const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_SYNC_TASK_NAME);
  if (registered) {
    await BackgroundTask.unregisterTaskAsync(BACKGROUND_SYNC_TASK_NAME);
  }
}

async function saveBackgroundSyncStatus(update: Partial<BackgroundSyncStatus>): Promise<void> {
  const current = await loadBackgroundSyncStatus();
  await AsyncStorage.setItem(statusKey, JSON.stringify({ ...current, ...update }));
}
