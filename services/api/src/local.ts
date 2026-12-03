import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Readable, Writable } from 'node:stream';
import { createApp, type MediaStore } from './app';
import type { GalleryFiles } from './galleries';
import { buildZip } from './zip-build';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';
import { samplePartners } from './sample-partners';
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

// Gallery files are kept in memory too, behind /dev-files, mimicking S3 presigned PUT and GET.
const galleryStore = new Map<string, { type: string; bytes: Uint8Array }>();
const devFileUrl = (key: string) => `${origin}/dev-files/${key.split('/').map(encodeURIComponent).join('/')}`;
const galleryFiles: GalleryFiles = {
  async uploadUrl(key) {
    return devFileUrl(key);
  },
  async viewUrl(key, downloadAs) {
    return devFileUrl(key) + (downloadAs ? `?download=${encodeURIComponent(downloadAs)}` : '');
  },
  async size(key) {
    return galleryStore.get(key)?.bytes.byteLength ?? null;
  },
  async removePrefix(prefix) {
    for (const k of [...galleryStore.keys()]) if (k.startsWith(prefix)) galleryStore.delete(k);
  },
  async startZip(key, entries) {
    const chunks: Buffer[] = [];
    const out = new Writable({ write: (chunk, _e, cb) => (chunks.push(chunk), cb()) });
    // Built in the background, like the zip Lambda.
    void buildZip(entries, async (k) => Readable.from([Buffer.from(galleryStore.get(k)?.bytes ?? new Uint8Array())]), out).then(() =>
      galleryStore.set(key, { type: 'application/zip', bytes: new Uint8Array(Buffer.concat(chunks)) }),
    );
  },
};

const repo = new MemoryRepo(loadSeedCreators());
for (const p of samplePartners()) void repo.putPartner(p);
const api = createApp({ repo, media, galleryFiles, authenticate: (c) => devAuthenticate(c, adminEmails) });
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
  .put('/dev-files/*', async (c) => {
    const key = decodeURIComponent(c.req.path.replace(/^\/dev-files\//, ''));
    galleryStore.set(key, { type: c.req.header('content-type') ?? 'application/octet-stream', bytes: new Uint8Array(await c.req.arrayBuffer()) });
    return c.body(null, 200);
  })
  .get('/dev-files/*', (c) => {
    const key = decodeURIComponent(c.req.path.replace(/^\/dev-files\//, ''));
    const item = galleryStore.get(key);
    if (!item) return c.notFound();
    const download = c.req.query('download');
    return c.body(item.bytes as unknown as ArrayBuffer, 200, {
      'Content-Type': item.type,
      ...(download ? { 'Content-Disposition': `attachment; filename="${download}"` } : {}),
    });
  })
  .route('/', api);

serve({ fetch: app.fetch, port }, () => console.log(`Lumora API (in-memory) on ${origin}`));
