import type { KeyValueStorage } from '@lumora/shared';

// Web build (mobile app in a phone browser): SecureStore isn't available, so use localStorage.
export const storage: KeyValueStorage = {
  getItem: async (k) => localStorage.getItem(k),
  setItem: async (k, v) => localStorage.setItem(k, v),
  removeItem: async (k) => localStorage.removeItem(k),
};
