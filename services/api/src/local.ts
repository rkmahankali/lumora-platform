import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createApp } from './app';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';
import { loadSeedCreators } from './seed-data';

// Local dev server: in-memory data seeded from the prototype, and unsigned `dev:` tokens instead of Cognito.
// Signing in as DEV_ADMIN_EMAIL (default admin@lumora.dev) unlocks /admin/verifications.
const adminEmails = process.env.DEV_ADMIN_EMAIL ?? 'admin@lumora.dev';
const api = createApp({ repo: new MemoryRepo(loadSeedCreators()), authenticate: (c) => devAuthenticate(c, adminEmails) });
const app = new Hono().use('*', cors()).route('/', api);
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, () => console.log(`Lumora API (in-memory) on http://localhost:${port}`));
