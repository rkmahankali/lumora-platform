import { parseDevToken } from '@lumora/shared';
import type { Context } from 'hono';
import type { AuthUser } from './app';

/** Accepts the unsigned `dev:` tokens issued by the apps' dev auth mode. Never used in AWS. */
export function devAuthenticate(c: Context): AuthUser | null {
  const parsed = parseDevToken(c.req.header('authorization')?.replace(/^Bearer /, '') ?? '');
  return parsed && { id: parsed.userId, email: parsed.email, name: parsed.name };
}
