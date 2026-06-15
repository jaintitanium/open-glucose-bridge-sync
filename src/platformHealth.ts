import { Linking, Platform } from 'react-native';
import {
  getGlucosePermissionStatus,
  openSamsungHealthConnectSettings,
  readRecentGlucoseSamples,
  requestGlucosePermissions,
  writeGlucoseSample as writeHealthConnectGlucoseSample,
} from './healthConnect';

export type GlucosePermissionStatus = {
  canRead: boolean;
  canWrite: boolean;
};

export const healthPlatform = Platform.select({
  ios: {
    storeName: 'Apple Health',
    permissionName: 'HealthKit',
    shareName: 'Apple Health Sync',
    connectTitle: 'Connect Apple Health safely',
    connectAction: 'Continue to Apple Health',
    unavailableMessage: 'Apple Health permissions can be tested on the iPhone TestFlight build.',
  },
  android: {
    storeName: 'Health Connect',
    permissionName: 'Health Connect',
    shareName: 'Samsung Health Share',
    connectTitle: 'Connect Health Connect safely',
    connectAction: 'Continue to Health Connect',
    unavailableMessage: 'Health Connect permissions can be tested on the Samsung Android build.',
  },
  default: {
    storeName: 'Health app',
    permissionName: 'Health permissions',
    shareName: 'Health Sync',
    connectTitle: 'Connect health permissions safely',
    connectAction: 'Continue to health permissions',
    unavailableMessage: 'Health sync requires iOS or Android.',
  },
});

const bloodGlucoseType = 'HKQuantityTypeIdentifierBloodGlucose';

export async function getPlatformGlucosePermissionStatus(): Promise<GlucosePermissionStatus> {
  if (Platform.OS === 'android') {
    return getGlucosePermissionStatus();
  }

  if (Platform.OS === 'ios') {
    const HealthKit = await import('@kingstinct/react-native-healthkit');
    const available = await HealthKit.isHealthDataAvailableAsync();
    if (!available) {
      return { canRead: false, canWrite: false };
    }

    const writeStatus = HealthKit.authorizationStatusFor(bloodGlucoseType);
    return { canRead: writeStatus === 2, canWrite: writeStatus === 2 };
  }

  return { canRead: false, canWrite: false };
}

export async function requestPlatformGlucosePermissions(): Promise<GlucosePermissionStatus> {
  if (Platform.OS === 'android') {
    const granted = await requestGlucosePermissions();
    return {
      canRead: granted.some((permission) => permission.accessType === 'read' && permission.recordType === 'BloodGlucose'),
      canWrite: granted.some((permission) => permission.accessType === 'write' && permission.recordType === 'BloodGlucose'),
    };
  }

  if (Platform.OS === 'ios') {
    const HealthKit = await import('@kingstinct/react-native-healthkit');
    const available = await HealthKit.isHealthDataAvailableAsync();
    if (!available) {
      throw new Error('Apple Health is not available on this iPhone.');
    }

    const granted = await HealthKit.requestAuthorization({
      toRead: [bloodGlucoseType],
      toShare: [bloodGlucoseType],
    });

    return { canRead: granted, canWrite: granted };
  }

  throw new Error('Health sync requires iOS or Android.');
}

export async function openPlatformHealthSettings(): Promise<void> {
  if (Platform.OS === 'android') {
    openSamsungHealthConnectSettings();
    return;
  }

  if (Platform.OS === 'ios') {
    await Linking.openSettings();
    return;
  }

  throw new Error('Health sync requires iOS or Android.');
}

export async function writePlatformGlucoseSample(valueMgDl: number, isoTime: string) {
  const date = new Date(isoTime);
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Glucose reading timestamp is invalid. Nothing was written to the health store.');
  }

  if (Platform.OS === 'android') {
    return writeHealthConnectGlucoseSample(valueMgDl, isoTime);
  }

  if (Platform.OS === 'ios') {
    const HealthKit = await import('@kingstinct/react-native-healthkit');
    return HealthKit.saveQuantitySample(
      bloodGlucoseType,
      'mg/dL',
      valueMgDl,
      date,
      date,
      {
        HKWasUserEntered: false,
        HKExternalUUID: `open-glucose-bridge-sync-${isoTime}-${valueMgDl}`,
      }
    );
  }

  throw new Error('Health sync requires iOS or Android.');
}

export async function readRecentPlatformGlucoseSamples(startTime: string, endTime: string) {
  if (Platform.OS === 'android') {
    return readRecentGlucoseSamples(startTime, endTime);
  }

  if (Platform.OS === 'ios') {
    const HealthKit = await import('@kingstinct/react-native-healthkit');
    const samples = await HealthKit.queryQuantitySamples(bloodGlucoseType, {
      unit: 'mg/dL',
      limit: 50,
      ascending: false,
      filter: {
        date: {
          startDate: new Date(startTime),
          endDate: new Date(endTime),
        },
      },
    });

    return { records: samples };
  }

  return { records: [] };
}
