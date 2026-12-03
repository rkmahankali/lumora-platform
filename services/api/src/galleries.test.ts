import { devToken, GALLERY_QUOTA_BYTES, type Booking, type Creator, type Gallery, type GalleryItem } from '@lumora/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { devAuthenticate } from './dev-auth';
import type { GalleryFiles, ZipEntry } from './galleries';
import { MemoryRepo } from './memory-repo';

const CREATOR = devToken('creator@example.com', 'Robin Creator');
const OTHER = devToken('other@example.com', 'Other Creator');
const CLIENT = devToken('client@example.com', 'Casey Client');

let repo: MemoryRepo;
let app: ReturnType<typeof createApp>;
let stored: Map<string, number>;
let zips: { key: string; entries: ZipEntry[]; filename: string }[];

const files: GalleryFiles = {
  uploadUrl: async (key) => `https://upload.test/${key}`,
  viewUrl: async (key, as) => `https://view.test/${key}${as ? `?as=${as}` : ''}`,
  size: async (key) => stored.get(key) ?? null,
  removePrefix: async (prefix) => {
    for (const k of [...stored.keys()]) if (k.startsWith(prefix)) stored.delete(k);
  },
  startZip: async (key, entries, filename) => {
    zips.push({ key, entries, filename });
  },
};

async function call<T = any>(method: string, path: string, token?: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await app.request(path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as T };
}

async function becomeCreator(token: string, name: string) {
  return (await call<{ creator: Creator }>('PUT', '/me/creator', token, { name, roles: ['photographer'], city: 'London', hourlyRatePence: 20_000 })).json.creator;
}

async function newGallery(extra: Record<string, unknown> = {}) {
  const res = await call<{ gallery: Gallery }>('POST', '/galleries', CREATOR, { title: 'Ana & Leo', clientName: 'Ana', ...extra });
  expect(res.status).toBe(201);
  return res.json.gallery;
}

/** Uploads a photo the way the browser does: start, PUT the three files, complete. */
async function upload(gallery: Gallery, filename = 'IMG_0001.jpg', bytes = 5_000_000, setId = 'highlights') {
  const start = await call<{ item: GalleryItem; upload: Record<string, string> }>('POST', `/galleries/${gallery.id}/items`, CREATOR, {
    setId,
    filename,
    contentType: filename.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg',
    bytes,
  });
  expect(start.status).toBe(201);
  for (const [part, url] of Object.entries(start.json.upload)) stored.set(url.replace('https://upload.test/', ''), part === 'original' ? bytes : 200_000);
  const done = await call<{ item: GalleryItem }>('POST', `/galleries/${gallery.id}/items/${start.json.item.id}/complete`, CREATOR);
  expect(done.status).toBe(200);
  return done.json.item;
}

const publish = (g: Gallery, patch: Record<string, unknown> = {}) => call<{ gallery: Gallery }>('PUT', `/galleries/${g.id}`, CREATOR, { published: true, ...patch });

beforeEach(async () => {
  repo = new MemoryRepo([]);
  stored = new Map();
  zips = [];
  app = createApp({ repo, galleryFiles: files, authenticate: (c) => devAuthenticate(c, ''), now: () => new Date('2026-10-16T12:00:00Z') });
  await becomeCreator(CREATOR, 'Robin Creator');
});

describe('creator galleries', () => {
  it('needs a creator profile', async () => {
    expect((await call('GET', '/galleries', CLIENT)).status).toBe(403);
  });

  it('creates a gallery, uploads a photo and counts its storage', async () => {
    const g = await newGallery();
    expect(g.published).toBe(false);
    expect(g.token.length).toBeGreaterThanOrEqual(20);
    const item = await upload(g);
    expect(item.status).toBe('ready');
    const view = await call<{ gallery: Gallery; items: unknown[]; storage: { usedBytes: number } }>('GET', `/galleries/${g.id}`, CREATOR);
    expect(view.json.items).toHaveLength(1);
    expect(view.json.gallery).toMatchObject({ itemCount: 1, bytes: 5_000_000, coverItemId: item.id });
    expect(view.json.storage.usedBytes).toBe(5_000_000);
  });

  it('refuses an upload whose file never arrived and gives the space back', async () => {
    const g = await newGallery();
    const start = await call('POST', `/galleries/${g.id}/items`, CREATOR, { setId: 'highlights', filename: 'a.jpg', contentType: 'image/jpeg', bytes: 1000 });
    expect((await call('POST', `/galleries/${g.id}/items/${start.json.item.id}/complete`, CREATOR)).status).toBe(400);
    expect(await repo.getGalleryStorage(g.creatorId)).toBe(0);
  });

  it('rejects files that are not photos or videos, and uploads beyond the 50 GB quota', async () => {
    const g = await newGallery();
    const bad = await call('POST', `/galleries/${g.id}/items`, CREATOR, { setId: 'highlights', filename: 'a.pdf', contentType: 'application/pdf', bytes: 10 });
    expect(bad.status).toBe(400);
    await repo.reserveGalleryStorage(g.creatorId, GALLERY_QUOTA_BYTES - 1000, GALLERY_QUOTA_BYTES);
    const full = await call('POST', `/galleries/${g.id}/items`, CREATOR, { setId: 'highlights', filename: 'a.jpg', contentType: 'image/jpeg', bytes: 2000 });
    expect(full.status).toBe(409);
  });

  it('keeps galleries private to the creator who made them', async () => {
    const g = await newGallery();
    await becomeCreator(OTHER, 'Other Creator');
    expect((await call('GET', `/galleries/${g.id}`, OTHER)).status).toBe(404);
    expect((await call('GET', '/galleries', OTHER)).json.galleries).toHaveLength(0);
  });

  it('moves photos out of a removed set and frees storage when deleting', async () => {
    const g = await newGallery();
    await call('PUT', `/galleries/${g.id}`, CREATOR, { sets: [{ id: 'highlights', name: 'Highlights' }, { id: 'party', name: 'Party' }] });
    const item = await upload(g, 'p.jpg', 1000, 'party');
    await call('PUT', `/galleries/${g.id}`, CREATOR, { sets: [{ id: 'highlights', name: 'Highlights' }] });
    expect((await repo.getGalleryItem(g.id, item.id))?.setId).toBe('highlights');
    expect((await call('DELETE', `/galleries/${g.id}`, CREATOR)).status).toBe(200);
    expect(await repo.getGalleryStorage(g.creatorId)).toBe(0);
    expect(stored.size).toBe(0);
    expect(await repo.getGalleryByToken(g.token)).toBeNull();
  });
});

describe('share link', () => {
  it('stays closed until published, then shows the photos and counts visits', async () => {
    const g = await newGallery();
    await upload(g);
    expect((await call('GET', `/g/${g.token}`)).status).toBe(404);
    await publish(g);
    const open = await call('GET', `/g/${g.token}?visit=1`);
    expect(open.status).toBe(200);
    expect(open.json.gallery).toMatchObject({ title: 'Ana & Leo', creator: { name: 'Robin Creator' }, allowDownloads: true });
    expect(open.json.gallery.items).toHaveLength(1);
    expect(open.json.gallery.cover.thumbUrl).toContain('thumb.jpg');
    expect(open.json.gallery).not.toHaveProperty('token');
    expect((await repo.getGallery(g.id))?.views).toBe(1);
  });

  it('asks for the access code', async () => {
    const g = await newGallery();
    await publish(g, { accessCode: 'Kew2026' });
    const none = await call('GET', `/g/${g.token}`);
    expect(none.status).toBe(401);
    expect(none.json.needsCode).toBe(true);
    expect((await call('GET', `/g/${g.token}`, undefined, undefined, { 'x-gallery-code': 'nope' })).status).toBe(401);
    expect((await call('GET', `/g/${g.token}`, undefined, undefined, { 'x-gallery-code': 'kew2026' })).status).toBe(200);
  });

  it('stops working after the expiry date', async () => {
    const g = await newGallery();
    await publish(g, { expiresAt: '2026-10-15' });
    expect((await call('GET', `/g/${g.token}`)).status).toBe(410);
    await publish(g, { expiresAt: '' });
    expect((await call('GET', `/g/${g.token}`)).status).toBe(200);
  });

  it('keeps favourites per visitor and shows them to the creator', async () => {
    const g = await newGallery();
    const item = await upload(g);
    await publish(g);
    const fav = await call('POST', `/g/${g.token}/favourites`, undefined, { name: 'Ana', email: 'Ana@Example.com', itemId: item.id, on: true });
    expect(fav.json.itemIds).toEqual([item.id]);
    expect((await call('GET', `/g/${g.token}/favourites?email=ana@example.com`)).json.itemIds).toEqual([item.id]);
    expect((await call('GET', `/g/${g.token}/favourites?email=leo@example.com`)).json.itemIds).toEqual([]);
    const mine = await call('GET', `/galleries/${g.id}`, CREATOR);
    expect(mine.json.favourites[0]).toMatchObject({ name: 'Ana', email: 'ana@example.com', itemIds: [item.id] });
  });

  it('downloads single photos and zips, and can turn downloads off', async () => {
    const g = await newGallery();
    await call('PUT', `/galleries/${g.id}`, CREATOR, { sets: [{ id: 'highlights', name: 'Highlights' }, { id: 'party', name: 'Party' }] });
    const a = await upload(g, 'IMG_1.jpg');
    await upload(g, 'IMG_1.jpg', 1000, 'party');
    await publish(g);
    const one = await call('GET', `/g/${g.token}/items/${a.id}/download`);
    expect(one.json.url).toContain('original.jpg?as=IMG_1.jpg');
    const zip = await call('POST', `/g/${g.token}/zip`, undefined, {});
    expect(zip.status).toBe(200);
    expect(zips[0]!.entries.map((e) => e.name)).toEqual(['Highlights/IMG_1.jpg', 'Party/IMG_1.jpg']);
    expect(zips[0]!.filename).toBe('Ana & Leo.zip');
    expect((await call('GET', `/g/${g.token}/zip/${zip.json.jobId}`)).json.ready).toBe(false);
    stored.set(zips[0]!.key, 1);
    expect((await call('GET', `/g/${g.token}/zip/${zip.json.jobId}`)).json).toMatchObject({ ready: true });
    await call('POST', `/g/${g.token}/zip`, undefined, { setId: 'party' });
    expect(zips[1]!.entries.map((e) => e.name)).toEqual(['IMG_1.jpg']);
    expect((await repo.getGallery(g.id))?.downloads).toBe(3);
    await publish(g, { allowDownloads: false });
    expect((await call('GET', `/g/${g.token}/items/${a.id}/download`)).status).toBe(403);
  });
});

describe('booking galleries', () => {
  it('shows a published gallery to the client of the booking', async () => {
    const me = await call<{ creator: Creator }>('GET', '/me', CREATOR);
    const booking = (
      await call<{ booking: Booking }>('POST', '/bookings', CLIENT, {
        occasion: 'wedding',
        date: '2026-11-14',
        startTime: '14:00',
        hours: 3,
        address: 'Kew Gardens, London',
        crew: [{ creatorId: me.json.creator.id, role: 'photographer' }],
      })
    ).json.booking;
    const g = await newGallery({ bookingId: booking.id });
    expect((await call('GET', `/bookings/${booking.id}/galleries`, CLIENT)).json.galleries).toHaveLength(0);
    await publish(g, { accessCode: 'Kew2026' });
    const list = await call('GET', `/bookings/${booking.id}/galleries`, CLIENT);
    expect(list.json.galleries).toEqual([expect.objectContaining({ title: 'Ana & Leo', token: g.token, accessCode: 'Kew2026' })]);
    expect((await call('GET', `/bookings/${booking.id}/galleries`, OTHER)).status).toBe(404);
  });

  it('will not link a booking the creator did not work on', async () => {
    const res = await call('POST', '/galleries', CREATOR, { title: 'x', clientName: 'y', bookingId: 'nope' });
    expect(res.status).toBe(400);
  });
});
