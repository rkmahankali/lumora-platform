import { AuthClient, LumoraApi, type CrewRole, type KeyValueStorage, type Session } from '@lumora/shared';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

const userPoolClientId = process.env.EXPO_PUBLIC_USER_POOL_CLIENT_ID;
/** Without deployed settings the app uses the local in-memory API (10.0.2.2 is the host from the Android emulator). */
const apiUrl = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787');
export const devMode = !userPoolClientId;

const storage: KeyValueStorage = {
  getItem: (k) => SecureStore.getItemAsync(k.replace(/[^\w.-]/g, '_')),
  setItem: (k, v) => SecureStore.setItemAsync(k.replace(/[^\w.-]/g, '_'), v),
  removeItem: (k) => SecureStore.deleteItemAsync(k.replace(/[^\w.-]/g, '_')),
};

export interface CrewPick {
  creatorId: string;
  name: string;
  role: CrewRole;
  hourlyRatePence: number;
}

interface Runtime {
  auth: AuthClient;
  api: LumoraApi;
  session: Session | null;
  sessionReady: boolean;
  crew: CrewPick[];
  setCrew: (crew: CrewPick[]) => void;
}

const RuntimeContext = createContext<Runtime | null>(null);

export function RuntimeProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [crew, setCrew] = useState<CrewPick[]>([]);

  const { auth, api } = useMemo(() => {
    const auth = new AuthClient(
      devMode ? { mode: 'dev' } : { mode: 'cognito', region: process.env.EXPO_PUBLIC_REGION ?? 'eu-west-2', userPoolClientId: userPoolClientId! },
      storage,
    );
    return { auth, api: new LumoraApi(apiUrl, () => auth.getIdToken()) };
  }, []);

  useEffect(() => {
    auth.currentSession().then(setSession);
    return auth.onChange(setSession);
  }, [auth]);

  return (
    <RuntimeContext.Provider value={{ auth, api, session: session ?? null, sessionReady: session !== undefined, crew, setCrew }}>
      {children}
    </RuntimeContext.Provider>
  );
}

export function useRuntime(): Runtime {
  const ctx = useContext(RuntimeContext);
  if (!ctx) throw new Error('useRuntime outside RuntimeProvider');
  return ctx;
}

export function useLoad<T>(load: (api: LumoraApi) => Promise<T>, deps: unknown[], pollMs?: number) {
  const { api } = useRuntime();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    load(api)
      .then((d) => !cancelled && (setData(d), setError(null)))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, tick, ...deps]);

  useEffect(() => {
    if (!pollMs) return;
    const t = setInterval(reload, pollMs);
    return () => clearInterval(t);
  }, [pollMs, reload]);

  return { data, error, reload };
}
