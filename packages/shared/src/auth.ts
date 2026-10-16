/**
 * Minimal Cognito user-pool client built on fetch, so the web and mobile apps share one
 * implementation without pulling in the Amplify SDK. In `dev` mode (local API, no AWS)
 * it issues unsigned `dev:` tokens that only the local dev server accepts.
 */

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type AuthConfig =
  | { mode: 'cognito'; region: string; userPoolClientId: string }
  | { mode: 'dev' };

export interface Session {
  idToken: string;
  refreshToken?: string;
  /** epoch ms */
  expiresAt: number;
  userId: string;
  email: string;
  name: string;
}

export class AuthError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const STORAGE_KEY = 'lumora.session';

export function devToken(email: string, name: string): string {
  return `dev:${encodeURIComponent(email.toLowerCase())}:${encodeURIComponent(name)}`;
}

export function parseDevToken(token: string): { userId: string; email: string; name: string } | null {
  const [prefix, email, name] = token.split(':');
  if (prefix !== 'dev' || !email) return null;
  const decodedEmail = decodeURIComponent(email);
  return { userId: `dev-${decodedEmail}`, email: decodedEmail, name: decodeURIComponent(name ?? '') || decodedEmail };
}

function decodeJwt(token: string): Record<string, unknown> {
  const payload = token.split('.')[1] ?? '';
  const b64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
  const json = decodeURIComponent(
    Array.from(atob(b64), (ch) => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );
  return JSON.parse(json) as Record<string, unknown>;
}

export class AuthClient {
  private session: Session | null = null;
  private loaded = false;
  private listeners = new Set<(s: Session | null) => void>();

  constructor(
    private config: AuthConfig,
    private storage: KeyValueStorage,
  ) {}

  onChange(fn: (s: Session | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async currentSession(): Promise<Session | null> {
    if (!this.loaded) {
      const raw = await this.storage.getItem(STORAGE_KEY);
      this.session = raw ? (JSON.parse(raw) as Session) : null;
      this.loaded = true;
    }
    if (this.session && this.config.mode === 'cognito' && this.session.expiresAt - Date.now() < 60_000) {
      try {
        await this.refresh();
      } catch {
        await this.setSession(null);
      }
    }
    return this.session;
  }

  async getIdToken(): Promise<string | null> {
    return (await this.currentSession())?.idToken ?? null;
  }

  async signUp(email: string, password: string, name: string): Promise<{ needsConfirmation: boolean }> {
    if (this.config.mode === 'dev') {
      await this.signIn(email, password, name);
      return { needsConfirmation: false };
    }
    const res = await this.call<{ UserConfirmed: boolean }>('SignUp', {
      ClientId: this.config.userPoolClientId,
      Username: email,
      Password: password,
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'name', Value: name },
      ],
    });
    return { needsConfirmation: !res.UserConfirmed };
  }

  async confirmSignUp(email: string, code: string): Promise<void> {
    if (this.config.mode === 'dev') return;
    await this.call('ConfirmSignUp', { ClientId: this.config.userPoolClientId, Username: email, ConfirmationCode: code });
  }

  async resendCode(email: string): Promise<void> {
    if (this.config.mode === 'dev') return;
    await this.call('ResendConfirmationCode', { ClientId: this.config.userPoolClientId, Username: email });
  }

  async signIn(email: string, password: string, devName?: string): Promise<Session> {
    if (this.config.mode === 'dev') {
      const token = devToken(email, devName ?? email.split('@')[0] ?? email);
      const claims = parseDevToken(token)!;
      const session: Session = { idToken: token, expiresAt: Number.MAX_SAFE_INTEGER, ...claims };
      await this.setSession(session);
      return session;
    }
    const res = await this.call<{ AuthenticationResult?: AuthResult; ChallengeName?: string }>('InitiateAuth', {
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: this.config.userPoolClientId,
      AuthParameters: { USERNAME: email, PASSWORD: password },
    });
    if (!res.AuthenticationResult) throw new AuthError(res.ChallengeName ?? 'Unknown', 'Additional sign-in step required');
    const session = this.toSession(res.AuthenticationResult);
    await this.setSession(session);
    return session;
  }

  async signOut(): Promise<void> {
    await this.setSession(null);
  }

  private async refresh(): Promise<void> {
    if (this.config.mode !== 'cognito' || !this.session?.refreshToken) throw new AuthError('NoSession', 'Not signed in');
    const res = await this.call<{ AuthenticationResult: AuthResult }>('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: this.config.userPoolClientId,
      AuthParameters: { REFRESH_TOKEN: this.session.refreshToken },
    });
    await this.setSession(this.toSession(res.AuthenticationResult, this.session.refreshToken));
  }

  private toSession(r: AuthResult, existingRefresh?: string): Session {
    const claims = decodeJwt(r.IdToken);
    return {
      idToken: r.IdToken,
      refreshToken: r.RefreshToken ?? existingRefresh,
      expiresAt: Date.now() + r.ExpiresIn * 1000,
      userId: String(claims.sub),
      email: String(claims.email ?? ''),
      name: String(claims.name ?? claims.email ?? ''),
    };
  }

  private async setSession(s: Session | null) {
    this.session = s;
    this.loaded = true;
    if (s) await this.storage.setItem(STORAGE_KEY, JSON.stringify(s));
    else await this.storage.removeItem(STORAGE_KEY);
    this.listeners.forEach((fn) => fn(s));
  }

  private async call<T>(action: string, body: unknown): Promise<T> {
    if (this.config.mode !== 'cognito') throw new Error('Cognito is not configured');
    const res = await fetch(`https://cognito-idp.${this.config.region}.amazonaws.com/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.1',
        'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as T & { __type?: string; message?: string };
    if (!res.ok) {
      const code = (json.__type ?? 'Error').split('#').pop()!;
      throw new AuthError(code, json.message ?? code);
    }
    return json;
  }
}

interface AuthResult {
  IdToken: string;
  RefreshToken?: string;
  ExpiresIn: number;
}
