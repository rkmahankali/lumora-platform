import { parseDevToken } from '@lumora/shared';
import type { Context } from 'hono';
import type { AuthUser } from './app';
import { ADMIN_GROUP } from './claims';

/**
 * Accepts the unsigned `dev:` tokens issued by the apps' dev auth mode. Never used in AWS.
 * Emails listed in DEV_ADMIN_EMAIL (comma-separated) sign in as members of the admins group.
 */
export function devAuthenticate(c: Context, adminEmails = process.env.DEV_ADMIN_EMAIL ?? ''): AuthUser | null {
  const parsed = parseDevToken(c.req.header('authorization')?.replace(/^Bearer /, '') ?? '');
  if (!parsed) return null;
  const admins = adminEmails.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return { id: parsed.userId, email: parsed.email, name: parsed.name, groups: admins.includes(parsed.email.toLowerCase()) ? [ADMIN_GROUP] : [] };
}
