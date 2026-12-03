import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createApp, type MediaStore } from './app';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';
import { loadSeedCreators } from './seed-data';

// Local dev server: in-memory data seeded from the prototype, and unsigned `dev:` tokens instead of Cognito.
// Signing in as DEV_ADMIN_EMAIL (default admin@lumora.dev) unlocks /admin.
const adminEmails = process.env.DEV_ADMIN_EMAIL ?? 'admin@lumora.dev';
const port = Number(process.env.PORT ?? 8787);
const origin = `http://localhost:${port}`;

// Uploaded media is kept in memory and served from /dev-media, mimicking S3 presigned POST.
const uploads = new Map<string, { type: string; bytes: ArrayBuffer }>();
const media: MediaStore = {
  async createUpload(key, contentType) {
    return { url: `${origin}/dev-media`, fields: { key, 'Content-Type': contentType }, publicUrl: `${origin}/dev-media/${key}` };
  },
};

const api = createApp({ repo: new MemoryRepo(loadSeedCreators()), media, authenticate: (c) => devAuthenticate(c, adminEmails) });
const app = new Hono()
  .use('*', cors())
  .post('/dev-media', async (c) => {
    const form = await c.req.parseBody();
    const file = form.file;
    if (typeof form.key !== 'string' || !(file instanceof File)) return c.text('Bad upload', 400);
    uploads.set(form.key, { type: String(form['Content-Type'] ?? file.type), bytes: await file.arrayBuffer() });
    return c.body(null, 204);
  })
  .get('/dev-media/*', (c) => {
    const item = uploads.get(c.req.path.replace(/^\/dev-media\//, ''));
    return item ? c.body(item.bytes, 200, { 'Content-Type': item.type }) : c.notFound();
  })
  .route('/', api);

serve({ fetch: app.fetch, port }, () => console.log(`Lumora API (in-memory) on ${origin}`));
