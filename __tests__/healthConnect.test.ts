/// <reference types="jest" />

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

const mockInitialize = jest.fn();
const mockGetGrantedPermissions = jest.fn();
const mockInsertRecords = jest.fn();
const mockReadRecords = jest.fn();
const mockRequestPermission = jest.fn();
const mockOpenHealthConnectSettings = jest.fn();

jest.mock('react-native-health-connect', () => ({
  initialize: mockInitialize,
  getGrantedPermissions: mockGetGrantedPermissions,
  insertRecords: mockInsertRecords,
  readRecords: mockReadRecords,
  requestPermission: mockRequestPermission,
  openHealthConnectSettings: mockOpenHealthConnectSettings,
  MealType: { UNKNOWN: 'UNKNOWN' },
  RelationToMeal: { UNKNOWN: 'UNKNOWN' },
  SpecimenSource: { INTERSTITIAL_FLUID: 'INTERSTITIAL_FLUID' },
  SdkAvailabilityStatus: {},
}));

import {
  getGlucosePermissionStatus,
  openSamsungHealthConnectSettings,
  readRecentGlucoseSamples,
  requestGlucosePermissions,
  writeGlucoseSample,
} from '../src/healthConnect';

describe('Health Connect adapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests read and write glucose permissions', async () => {
    mockRequestPermission.mockResolvedValue([]);

    await requestGlucosePermissions();

    expect(mockInitialize).toHaveBeenCalledTimes(1);
    expect(mockRequestPermission).toHaveBeenCalledWith([
      { accessType: 'read', recordType: 'BloodGlucose' },
      { accessType: 'write', recordType: 'BloodGlucose' },
    ]);
  });

  it('detects full glucose permission state', async () => {
    mockGetGrantedPermissions.mockResolvedValue([
      { accessType: 'read', recordType: 'BloodGlucose' },
      { accessType: 'write', recordType: 'BloodGlucose' },
    ]);

    await expect(getGlucosePermissionStatus()).resolves.toEqual({ canRead: true, canWrite: true });
  });

  it('detects partial glucose permission state', async () => {
    mockGetGrantedPermissions.mockResolvedValue([{ accessType: 'read', recordType: 'BloodGlucose' }]);

    await expect(getGlucosePermissionStatus()).resolves.toEqual({ canRead: true, canWrite: false });
  });

  it('writes glucose records with explicit Health Connect metadata', async () => {
    mockInsertRecords.mockResolvedValue([]);

    await writeGlucoseSample(215, '2026-06-13T07:55:00.000Z');

    expect(mockInsertRecords).toHaveBeenCalledWith([
      {
        recordType: 'BloodGlucose',
        time: '2026-06-13T07:55:00.000Z',
        level: {
          value: 215,
          unit: 'milligramsPerDeciliter',
        },
        specimenSource: 'INTERSTITIAL_FLUID',
        mealType: 'UNKNOWN',
        relationToMeal: 'UNKNOWN',
        metadata: {
          clientRecordId: 'libre-2026-06-13T07:55:00.000Z-215',
        },
      },
    ]);
  });

  it('reads recent glucose samples in descending order', async () => {
    mockReadRecords.mockResolvedValue({ records: [] });

    await readRecentGlucoseSamples('2026-06-13T07:00:00.000Z', '2026-06-13T08:00:00.000Z');

    expect(mockReadRecords).toHaveBeenCalledWith('BloodGlucose', {
      timeRangeFilter: {
        operator: 'between',
        startTime: '2026-06-13T07:00:00.000Z',
        endTime: '2026-06-13T08:00:00.000Z',
      },
      ascendingOrder: false,
      pageSize: 50,
    });
  });

  it('opens Health Connect settings through the native module', () => {
    openSamsungHealthConnectSettings();

    expect(mockOpenHealthConnectSettings).toHaveBeenCalledTimes(1);
  });
});
