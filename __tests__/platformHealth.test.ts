/// <reference types="jest" />

jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
    select: (options: Record<string, unknown>) => options.ios ?? options.default,
  },
  Linking: {
    openSettings: jest.fn(),
  },
}));

jest.mock('react-native-health-connect', () => ({
  initialize: jest.fn(),
  getGrantedPermissions: jest.fn(),
  insertRecords: jest.fn(),
  readRecords: jest.fn(),
  requestPermission: jest.fn(),
  openHealthConnectSettings: jest.fn(),
  MealType: { UNKNOWN: 'UNKNOWN' },
  RelationToMeal: { UNKNOWN: 'UNKNOWN' },
  SpecimenSource: { INTERSTITIAL_FLUID: 'INTERSTITIAL_FLUID' },
  SdkAvailabilityStatus: {},
}));

const mockIsHealthDataAvailableAsync = jest.fn();
const mockRequestAuthorization = jest.fn();
const mockAuthorizationStatusFor = jest.fn();
const mockSaveQuantitySample = jest.fn();
const mockQueryQuantitySamples = jest.fn();

jest.mock('@kingstinct/react-native-healthkit', () => ({
  isHealthDataAvailableAsync: mockIsHealthDataAvailableAsync,
  requestAuthorization: mockRequestAuthorization,
  authorizationStatusFor: mockAuthorizationStatusFor,
  saveQuantitySample: mockSaveQuantitySample,
  queryQuantitySamples: mockQueryQuantitySamples,
}));

import {
  getPlatformGlucosePermissionStatus,
  openPlatformHealthSettings,
  readRecentPlatformGlucoseSamples,
  requestPlatformGlucosePermissions,
  writePlatformGlucoseSample,
} from '../src/platformHealth';
import { Linking } from 'react-native';

describe('platform health adapter on iOS', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requests Apple Health read and write glucose authorization', async () => {
    mockIsHealthDataAvailableAsync.mockResolvedValue(true);
    mockRequestAuthorization.mockResolvedValue(true);

    await expect(requestPlatformGlucosePermissions()).resolves.toEqual({ canRead: true, canWrite: true });

    expect(mockRequestAuthorization).toHaveBeenCalledWith({
      toRead: ['HKQuantityTypeIdentifierBloodGlucose'],
      toShare: ['HKQuantityTypeIdentifierBloodGlucose'],
    });
  });

  it('checks Apple Health write authorization status', async () => {
    mockIsHealthDataAvailableAsync.mockResolvedValue(true);
    mockAuthorizationStatusFor.mockReturnValue(2);

    await expect(getPlatformGlucosePermissionStatus()).resolves.toEqual({ canRead: true, canWrite: true });

    expect(mockAuthorizationStatusFor).toHaveBeenCalledWith('HKQuantityTypeIdentifierBloodGlucose');
  });

  it('writes a blood glucose sample to Apple Health with HealthKit units and metadata', async () => {
    mockSaveQuantitySample.mockResolvedValue({ uuid: 'sample-1' });

    await writePlatformGlucoseSample(132, '2026-06-14T14:47:30.000Z');

    expect(mockSaveQuantitySample).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierBloodGlucose',
      'mg/dL',
      132,
      new Date('2026-06-14T14:47:30.000Z'),
      new Date('2026-06-14T14:47:30.000Z'),
      {
        HKWasUserEntered: false,
        HKExternalUUID: 'open-glucose-bridge-sync-2026-06-14T14:47:30.000Z-132',
      }
    );
  });

  it('rejects invalid timestamps before calling Apple Health', async () => {
    await expect(writePlatformGlucoseSample(132, 'not a date')).rejects.toThrow('timestamp is invalid');

    expect(mockSaveQuantitySample).not.toHaveBeenCalled();
  });

  it('reads recent blood glucose samples from Apple Health', async () => {
    mockQueryQuantitySamples.mockResolvedValue([{ uuid: 'sample-1' }]);

    await expect(
      readRecentPlatformGlucoseSamples('2026-06-14T14:37:30.000Z', '2026-06-14T14:48:30.000Z')
    ).resolves.toEqual({ records: [{ uuid: 'sample-1' }] });

    expect(mockQueryQuantitySamples).toHaveBeenCalledWith('HKQuantityTypeIdentifierBloodGlucose', {
      unit: 'mg/dL',
      limit: 50,
      ascending: false,
      filter: {
        date: {
          startDate: new Date('2026-06-14T14:37:30.000Z'),
          endDate: new Date('2026-06-14T14:48:30.000Z'),
        },
      },
    });
  });

  it('opens iOS settings for Apple Health permission management', async () => {
    await openPlatformHealthSettings();

    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
  });
});
