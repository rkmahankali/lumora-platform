import { AuthClient, defaultContentRecord, LumoraApi, type ContentRecord, type CrewRole, type Session, type SiteContent } from '@lumora/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { storage } from './storage';

const userPoolClientId = process.env.EXPO_PUBLIC_USER_POOL_CLIENT_ID;
/** Without deployed settings the app uses the local in-memory API (10.0.2.2 is the host from the Android emulator). */
const apiUrl = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787');
export const devMode = !userPoolClientId;
/** Where the website (and its /images and /media files) is served; content image paths are relative to it. */
const webUrl = process.env.EXPO_PUBLIC_WEB_URL || 'http://localhost:3000';

export function resolveImage(path: string): string {
  return path.startsWith('/') ? `${webUrl.replace(/\/$/, '')}${path}` : path;
}

/** A page on the website, e.g. a client gallery's live link. */
export const webLink = (path: string) => `${webUrl.replace(/\/$/, '')}${path}`;

/** How often the app checks for newly published content while open. */
const CONTENT_POLL_MS = 30_000;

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
  content: SiteContent;
}

const RuntimeContext = createContext<Runtime | null>(null);

export function RuntimeProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [crew, setCrew] = useState<CrewPick[]>([]);
  const [contentRecord, setContentRecord] = useState<ContentRecord>(defaultContentRecord);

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

  // Published content: fetch now, then refresh on a timer and whenever the app comes back to the foreground.
  useEffect(() => {
    const load = () =>
      api.getContent().then(
        (r) => setContentRecord((cur) => (r.version !== cur.version ? r : cur)),
        () => undefined,
      );
    load();
    const t = setInterval(load, CONTENT_POLL_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [api]);

  return (
    <RuntimeContext.Provider value={{ auth, api, session: session ?? null, sessionReady: session !== undefined, crew, setCrew, content: contentRecord.content }}>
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
