import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createApp } from './app';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';
import { loadSeedCreators } from './seed-data';

// Local dev server: in-memory data seeded from the prototype, and unsigned `dev:` tokens instead of Cognito.
const api = createApp({ repo: new MemoryRepo(loadSeedCreators()), authenticate: devAuthenticate });
const app = new Hono().use('*', cors()).route('/', api);
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port }, () => console.log(`Lumora API (in-memory) on http://localhost:${port}`));
