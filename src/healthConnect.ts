import { Platform } from 'react-native';
import {
  getGrantedPermissions,
  initialize,
  insertRecords,
  MealType,
  openHealthConnectSettings,
  readRecords,
  RelationToMeal,
  requestPermission,
  SdkAvailabilityStatus,
  SpecimenSource,
} from 'react-native-health-connect';

const glucosePermissions = [
  { accessType: 'read' as const, recordType: 'BloodGlucose' as const },
  { accessType: 'write' as const, recordType: 'BloodGlucose' as const },
];

// Keep Health Connect access explicit and auditable. This adapter is intentionally thin so
// open-source reviewers can inspect exactly which health permissions and records are used.
export async function requestGlucosePermissions() {
  ensureAndroid();
  await initialize();
  return requestPermission(glucosePermissions);
}

export async function getGlucosePermissionStatus() {
  ensureAndroid();
  await initialize();
  const granted = await getGrantedPermissions();

  return {
    canRead: granted.some((permission) => permission.accessType === 'read' && permission.recordType === 'BloodGlucose'),
    canWrite: granted.some((permission) => permission.accessType === 'write' && permission.recordType === 'BloodGlucose'),
  };
}

export async function writeGlucoseSample(valueMgDl: number, isoTime: string) {
  ensureAndroid();
  await initialize();

  // Keep the record shape explicit so reviewers can audit exactly what is written.
  // Duplicate protection should be added before broader background sync is enabled.
  return insertRecords([
    {
      recordType: 'BloodGlucose',
      time: isoTime,
      level: {
        value: valueMgDl,
        unit: 'milligramsPerDeciliter',
      },
      specimenSource: SpecimenSource.INTERSTITIAL_FLUID,
      mealType: MealType.UNKNOWN,
      relationToMeal: RelationToMeal.UNKNOWN,
      metadata: {
        clientRecordId: `libre-${isoTime}-${valueMgDl}`,
      },
    },
  ]);
}

export async function readRecentGlucoseSamples(startTime: string, endTime: string) {
  ensureAndroid();
  await initialize();

  return readRecords('BloodGlucose', {
    timeRangeFilter: {
      operator: 'between',
      startTime,
      endTime,
    },
    ascendingOrder: false,
    pageSize: 50,
  });
}

export function openSamsungHealthConnectSettings() {
  ensureAndroid();
  openHealthConnectSettings();
}

export { SdkAvailabilityStatus };

function ensureAndroid() {
  if (Platform.OS !== 'android') {
    throw new Error('Health Connect is only available on Android devices.');
  }
}
