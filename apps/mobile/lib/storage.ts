import type { KeyValueStorage } from '@lumora/shared';
import * as SecureStore from 'expo-secure-store';

// Native: the session lives in the iOS Keychain / Android Keystore.
const safe = (k: string) => k.replace(/[^\w.-]/g, '_');
export const storage: KeyValueStorage = {
  getItem: (k) => SecureStore.getItemAsync(safe(k)),
  setItem: (k, v) => SecureStore.setItemAsync(safe(k), v),
  removeItem: (k) => SecureStore.deleteItemAsync(safe(k)),
};
