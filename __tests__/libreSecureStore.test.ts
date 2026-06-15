/// <reference types="jest" />

const mockSetItemAsync = jest.fn();
const mockGetItemAsync = jest.fn();
const mockDeleteItemAsync = jest.fn();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY',
  setItemAsync: mockSetItemAsync,
  getItemAsync: mockGetItemAsync,
  deleteItemAsync: mockDeleteItemAsync,
}));

import { clearLibreCredentials, loadLibreCredentials, saveLibreCredentials } from '../src/libreSecureStore';

describe('Libre SecureStore wrapper', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('saves Libre credentials in SecureStore with device-only keychain accessibility', async () => {
    await saveLibreCredentials({ email: 'person@example.com', password: 'secret' });

    expect(mockSetItemAsync).toHaveBeenCalledWith(
      'open-glucose-bridge-sync.libre.credentials.v1',
      JSON.stringify({ email: 'person@example.com', password: 'secret' }),
      { keychainAccessible: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY' }
    );
  });

  it('loads valid saved Libre credentials', async () => {
    mockGetItemAsync.mockResolvedValueOnce(JSON.stringify({ email: 'person@example.com', password: 'secret' }));

    await expect(loadLibreCredentials()).resolves.toEqual({ email: 'person@example.com', password: 'secret' });
  });

  it('returns null for absent or corrupted saved credentials', async () => {
    mockGetItemAsync.mockResolvedValueOnce(null).mockResolvedValueOnce('{bad json');

    await expect(loadLibreCredentials()).resolves.toBeNull();
    await expect(loadLibreCredentials()).resolves.toBeNull();
  });

  it('clears saved Libre credentials', async () => {
    await clearLibreCredentials();

    expect(mockDeleteItemAsync).toHaveBeenCalledWith('open-glucose-bridge-sync.libre.credentials.v1');
  });
});
