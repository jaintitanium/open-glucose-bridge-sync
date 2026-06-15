import * as SecureStore from 'expo-secure-store';

export type StoredLibreCredentials = {
  email: string;
  password: string;
};

const credentialsKey = 'open-glucose-bridge-sync.libre.credentials.v1';

// Libre credentials are medical-data-adjacent secrets. Keep them out of AsyncStorage,
// logs, screenshots, and crash reports; this wrapper is the only app path that persists them.
export async function saveLibreCredentials(credentials: StoredLibreCredentials): Promise<void> {
  await SecureStore.setItemAsync(credentialsKey, JSON.stringify(credentials), {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function loadLibreCredentials(): Promise<StoredLibreCredentials | null> {
  const raw = await SecureStore.getItemAsync(credentialsKey);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<StoredLibreCredentials>;
    return parsed.email && parsed.password ? { email: parsed.email, password: parsed.password } : null;
  } catch {
    return null;
  }
}

export async function clearLibreCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(credentialsKey);
}
