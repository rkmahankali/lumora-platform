'use client';

import { AuthClient, defaultContentRecord, LumoraApi, type ContentRecord, type CrewRole, type KeyValueStorage, type Session, type SiteContent } from '@lumora/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface WebConfig {
  apiUrl: string;
  region?: string;
  userPoolClientId?: string;
  mapsApiKey?: string;
}

/** Without a deployed config.json the app talks to the local in-memory API with dev sign-in. */
const LOCAL_CONFIG: WebConfig = { apiUrl: 'http://localhost:8787' };

const browserStorage: KeyValueStorage = {
  getItem: async (k) => localStorage.getItem(k),
  setItem: async (k, v) => localStorage.setItem(k, v),
  removeItem: async (k) => localStorage.removeItem(k),
};

export interface CrewPick {
  creatorId: string;
  name: string;
  role: CrewRole;
  hourlyRatePence: number;
}

interface Runtime {
  config: WebConfig;
  auth: AuthClient;
  api: LumoraApi;
  session: Session | null;
  /** false until the stored session has been read */
  sessionReady: boolean;
  /** false until /config.json has loaded; pages render their shell before this */
  ready: boolean;
  devMode: boolean;
  crew: CrewPick[];
  setCrew: (crew: CrewPick[]) => void;
  /** Live site content: defaults at build time, then whatever admins last published. */
  content: SiteContent;
  contentVersion: number;
  refreshContent: () => void;
}

/** How often open pages check for newly published content. */
const CONTENT_POLL_MS = 20_000;

const RuntimeContext = createContext<Runtime | null>(null);

export function RuntimeProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<WebConfig | null>(null);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [crew, setCrewState] = useState<CrewPick[]>([]);
  const [contentRecord, setContentRecord] = useState<ContentRecord>(defaultContentRecord);
  const [contentTick, setContentTick] = useState(0);
  const refreshContent = useCallback(() => setContentTick((n) => n + 1), []);

  useEffect(() => {
    fetch('/config.json')
      .then((r) => (r.ok ? (r.json() as Promise<WebConfig>) : LOCAL_CONFIG))
      .catch(() => LOCAL_CONFIG)
      .then(setConfig);
    try {
      setCrewState(JSON.parse(localStorage.getItem('lumora.crew') ?? '[]') as CrewPick[]);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo(() => {
    const cfg = config ?? LOCAL_CONFIG;
    const devMode = !cfg.userPoolClientId;
    const auth = new AuthClient(
      devMode ? { mode: 'dev' } : { mode: 'cognito', region: cfg.region!, userPoolClientId: cfg.userPoolClientId! },
      browserStorage,
    );
    return { config: cfg, ready: !!config, auth, devMode, api: new LumoraApi(cfg.apiUrl, () => auth.getIdToken()) };
  }, [config]);

  useEffect(() => {
    if (!value.ready) return;
    value.auth.currentSession().then(setSession);
    return value.auth.onChange(setSession);
  }, [value]);

  // Fetch published content, then keep it fresh while the page is open.
  useEffect(() => {
    if (!value.ready) return;
    value.api.getContent().then(
      (r) => setContentRecord((cur) => (r.version !== cur.version ? r : cur)),
      () => undefined,
    );
  }, [value, contentTick]);
  useEffect(() => {
    const t = setInterval(refreshContent, CONTENT_POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refreshContent();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshContent]);

  const setCrew = useCallback((next: CrewPick[]) => {
    setCrewState(next);
    try {
      localStorage.setItem('lumora.crew', JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }, []);

  // Children render before config loads (and during static export) so pages ship real HTML;
  // data loading waits for `ready`.
  return <RuntimeContext.Provider value={{ ...value, session: session ?? null, sessionReady: session !== undefined, crew, setCrew, content: contentRecord.content, contentVersion: contentRecord.version, refreshContent }}>{children}</RuntimeContext.Provider>;
}

export function useRuntime(): Runtime {
  const ctx = useContext(RuntimeContext);
  if (!ctx) throw new Error('useRuntime outside RuntimeProvider');
  return ctx;
}

/** Loads data with the API client, re-running when `deps` change; `reload` refetches on demand. */
export function useLoad<T>(load: (api: LumoraApi) => Promise<T>, deps: unknown[], pollMs?: number) {
  const { api, ready } = useRuntime();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    load(api)
      .then((d) => !cancelled && (setData(d), setError(null)))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, ready, tick, ...deps]);

  useEffect(() => {
    if (!pollMs) return;
    const t = setInterval(() => setTick((n) => n + 1), pollMs);
    return () => clearInterval(t);
  }, [pollMs]);

  return { data, error, reload: () => setTick((n) => n + 1) };
}
