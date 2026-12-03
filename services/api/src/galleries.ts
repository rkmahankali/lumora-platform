import {
  addGalleryItemSchema,
  createGallerySchema,
  galleryFavouriteSchema,
  galleryKindOf,
  galleryZipSchema,
  GALLERY_PREVIEW_MAX_BYTES,
  GALLERY_QUOTA_BYTES,
  moveGalleryItemSchema,
  updateGallerySchema,
  type Booking,
  type Gallery,
  type GalleryItem,
  type GalleryItemView,
  type PublicGallery,
  type UserProfile,
} from '@lumora/shared';
import { createHash, randomBytes } from 'node:crypto';
import type { Context, Hono } from 'hono';
import { ulid } from 'ulid';
import type { AuthUser, Env } from './app';
import { body, fail } from './http';
import type { GallerySettingsPatch, Repo } from './repo';

/** One file to put in a zip, and its name inside the zip. */
export interface ZipEntry {
  key: string;
  name: string;
}

/**
 * Private storage for gallery files. In AWS: an S3 bucket reached only through short-lived
 * signed links, plus a Lambda that builds zips. Locally: memory.
 */
export interface GalleryFiles {
  /** A link the browser can PUT a `contentType` file to; exactly `bytes` long when given. */
  uploadUrl(key: string, contentType: string, bytes?: number): Promise<string>;
  /** A link to read the file; with `downloadAs`, the browser saves it under that name. */
  viewUrl(key: string, downloadAs?: string): Promise<string>;
  /** The stored file's size, or null when it isn't there. */
  size(key: string): Promise<number | null>;
  removePrefix(prefix: string): Promise<void>;
  /** Starts building `key` as a zip of `entries`; poll `size(key)` until it exists. */
  startZip(key: string, entries: ZipEntry[], filename: string): Promise<void>;
}

const itemPrefix = (galleryId: string, itemId: string) => `galleries/${galleryId}/${itemId}/`;
const keys = (item: Pick<GalleryItem, 'galleryId' | 'id' | 'filename'>) => {
  const base = itemPrefix(item.galleryId, item.id);
  const ext = (item.filename.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? 'bin').toLowerCase();
  return { original: `${base}original.${ext}`, web: `${base}web.jpg`, thumb: `${base}thumb.jpg` };
};
/** Upload order: ULIDs sort by creation time even when the clock reads the same. */
const byUpload = (a: GalleryItem, b: GalleryItem) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
const zipKey = (galleryId: string, jobId: string) => `zips/${galleryId}/${jobId}.zip`;

/** A file name that is safe in a Content-Disposition header and inside a zip. */
const safeName = (name: string) => name.replace(/[^\w .()&',+-]+/g, '_').replace(/^[ .]+/, '').slice(0, 120) || 'file';

/** Unguessable share-link token. */
const newToken = () => randomBytes(15).toString('base64url');
/** Favourites are kept per email without storing the email in the key. */
const visitorIdOf = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 24);

/** Uploads that never finished are dropped after a day so their reserved storage comes back. */
const STALE_UPLOAD_MS = 24 * 60 * 60 * 1000;

interface GalleryCtx {
  repo: Repo;
  files?: GalleryFiles;
  now: () => Date;
}

async function itemView(files: GalleryFiles, item: GalleryItem): Promise<GalleryItemView> {
  const k = keys(item);
  const [thumbUrl, webUrl, videoUrl] = await Promise.all([
    files.viewUrl(k.thumb),
    files.viewUrl(k.web),
    item.kind === 'video' ? files.viewUrl(k.original) : Promise.resolve(undefined),
  ]);
  return { ...item, thumbUrl, webUrl, ...(videoUrl ? { videoUrl } : {}) };
}

/** Ready items, oldest first, each with its signed links. */
async function readyViews(files: GalleryFiles, items: GalleryItem[]) {
  const ready = items.filter((i) => i.status === 'ready').sort(byUpload);
  return Promise.all(ready.map((i) => itemView(files, i)));
}

/** Removes an item's files and record and gives back its storage. */
async function removeItem(ctx: GalleryCtx & { files: GalleryFiles }, gallery: Gallery, item: GalleryItem) {
  await ctx.files.removePrefix(itemPrefix(gallery.id, item.id));
  await ctx.repo.deleteGalleryItem(gallery.id, item.id);
  await ctx.repo.reserveGalleryStorage(gallery.creatorId, -item.bytes, GALLERY_QUOTA_BYTES);
  if (item.status === 'ready') await ctx.repo.addGalleryCounters(gallery.id, { itemCount: -1, bytes: -item.bytes });
}

function zipName(gallery: Pick<Gallery, 'title' | 'sets'>, setId?: string) {
  const set = setId ? gallery.sets.find((s) => s.id === setId) : undefined;
  return `${safeName(set ? `${gallery.title} - ${set.name}` : gallery.title)}.zip`;
}

/** Zip entries for the ready items, foldered by set when the whole gallery is zipped, with clashing names numbered. */
function zipEntries(gallery: Gallery, items: GalleryItem[], setId?: string): ZipEntry[] {
  const seen = new Map<string, number>();
  return items
    .filter((i) => i.status === 'ready' && (!setId || i.setId === setId))
    .sort((a, b) => gallery.sets.findIndex((s) => s.id === a.setId) - gallery.sets.findIndex((s) => s.id === b.setId) || byUpload(a, b))
    .map((i) => {
      const folder = setId ? '' : `${safeName(gallery.sets.find((s) => s.id === i.setId)?.name ?? 'Photos')}/`;
      let name = folder + safeName(i.filename);
      const n = seen.get(name) ?? 0;
      seen.set(name, n + 1);
      if (n) name = name.replace(/(\.[^.]*)?$/, (ext) => ` (${n})${ext}`);
      return { key: keys(i).original, name };
    });
}

// ── public: the client's share link ──────────────────────────────────────────

export function registerPublicGalleryRoutes(app: Hono<Env>, ctx: GalleryCtx) {
  const { repo, now } = ctx;
  const filesOrFail = () => ctx.files ?? fail(409, 'Client galleries are not configured');
  const today = () => now().toISOString().slice(0, 10);

  /** The gallery behind a share link, if the visitor may open it; throws the reason otherwise. */
  async function openGallery(c: Context<Env>) {
    const gallery = await repo.getGalleryByToken(c.req.param('token')!);
    if (!gallery || !gallery.published) fail(404, 'This gallery isn’t available. Ask your photographer for a new link.');
    if (gallery!.expiresAt && gallery!.expiresAt < today()) fail(410, 'This gallery has expired. Ask your photographer to extend it.');
    if (gallery!.accessCode) {
      const code = c.req.header('x-gallery-code')?.trim() ?? '';
      if (code.toLowerCase() !== gallery!.accessCode.toLowerCase()) {
        throw new CodeRequired(code ? 'That access code isn’t right.' : 'Enter the access code from your photographer.');
      }
    }
    return gallery!;
  }

  app.get('/g/:token', async (c) => {
    const files = filesOrFail();
    const gallery = await openGallery(c);
    const [items, creator] = await Promise.all([repo.listGalleryItems(gallery.id), repo.getCreator(gallery.creatorId)]);
    const views = await readyViews(files, items);
    // Count a visit once per page load, not for each refresh of the signed links.
    if (c.req.query('visit') === '1') await repo.addGalleryCounters(gallery.id, { views: 1 });
    const out: PublicGallery = {
      title: gallery.title,
      clientName: gallery.clientName,
      ...(gallery.eventDate ? { eventDate: gallery.eventDate } : {}),
      creator: { id: gallery.creatorId, name: creator?.name ?? 'Your photographer' },
      sets: gallery.sets.filter((s) => views.some((v) => v.setId === s.id)),
      cover: views.find((v) => v.id === gallery.coverItemId && v.kind === 'photo') ?? views.find((v) => v.kind === 'photo') ?? views[0],
      items: views,
      allowDownloads: gallery.allowDownloads,
      ...(gallery.expiresAt ? { expiresAt: gallery.expiresAt } : {}),
    };
    c.header('Cache-Control', 'no-store');
    return c.json({ gallery: out });
  });

  app.get('/g/:token/items/:itemId/download', async (c) => {
    const files = filesOrFail();
    const gallery = await openGallery(c);
    if (!gallery.allowDownloads) fail(403, 'Downloads are turned off for this gallery');
    const item = await repo.getGalleryItem(gallery.id, c.req.param('itemId'));
    if (!item || item.status !== 'ready') fail(404, 'Photo not found');
    await repo.addGalleryCounters(gallery.id, { downloads: 1 });
    return c.json({ url: await files.viewUrl(keys(item!).original, safeName(item!.filename)) });
  });

  app.get('/g/:token/favourites', async (c) => {
    const gallery = await openGallery(c);
    const email = c.req.query('email') ?? '';
    const fav = email ? await repo.getGalleryFavourites(gallery.id, visitorIdOf(email)) : null;
    return c.json({ itemIds: fav?.itemIds ?? [] });
  });

  app.post('/g/:token/favourites', async (c) => {
    const { name, email, itemId, on } = await body(c, galleryFavouriteSchema);
    const gallery = await openGallery(c);
    const item = await repo.getGalleryItem(gallery.id, itemId);
    if (!item) fail(404, 'Photo not found');
    const visitorId = visitorIdOf(email);
    const current = (await repo.getGalleryFavourites(gallery.id, visitorId))?.itemIds ?? [];
    const itemIds = on ? [...new Set([...current, itemId])] : current.filter((x) => x !== itemId);
    await repo.putGalleryFavourites(gallery.id, { visitorId, name, email: email.trim().toLowerCase(), itemIds, updatedAt: now().toISOString() });
    return c.json({ itemIds });
  });

  app.post('/g/:token/zip', async (c) => {
    const files = filesOrFail();
    const { setId } = await body(c, galleryZipSchema);
    const gallery = await openGallery(c);
    if (!gallery.allowDownloads) fail(403, 'Downloads are turned off for this gallery');
    const entries = zipEntries(gallery, await repo.listGalleryItems(gallery.id), setId);
    if (!entries.length) fail(404, 'There is nothing to download yet');
    const jobId = ulid();
    await files.startZip(zipKey(gallery.id, jobId), entries, zipName(gallery, setId));
    await repo.addGalleryCounters(gallery.id, { downloads: 1 });
    return c.json({ jobId });
  });

  app.get('/g/:token/zip/:jobId', async (c) => {
    const files = filesOrFail();
    const gallery = await openGallery(c);
    const jobId = c.req.param('jobId');
    if (!/^[0-9A-Z]{26}$/.test(jobId)) fail(404, 'Download not found');
    const key = zipKey(gallery.id, jobId);
    const ready = (await files.size(key)) !== null;
    return c.json(ready ? { ready, url: await files.viewUrl(key) } : { ready });
  });
}

/** The visitor needs (the right) access code; answered as 401 with `needsCode`. */
class CodeRequired extends Error {}

// ── signed in: the creator's galleries ───────────────────────────────────────

interface SignedInCtx extends GalleryCtx {
  loadMe: (auth: AuthUser) => Promise<UserProfile>;
  loadBooking: (c: Context<Env>) => Promise<{ booking: Booking; me: UserProfile }>;
}

export function registerGalleryRoutes(app: Hono<Env>, ctx: SignedInCtx) {
  const { repo, now, loadMe, loadBooking } = ctx;
  const iso = () => now().toISOString();
  const filesOrFail = () => ctx.files ?? fail(409, 'Client galleries are not configured');

  async function myCreatorId(c: Context<Env>) {
    const me = await loadMe(c.get('user'));
    return me.creatorId ?? fail(403, 'Set up your creator profile to deliver galleries');
  }

  /** The signed-in creator's gallery, or 404. */
  async function myGallery(c: Context<Env>) {
    const creatorId = await myCreatorId(c);
    const gallery = await repo.getGallery(c.req.param('id')!);
    if (!gallery || gallery.creatorId !== creatorId) fail(404, 'Gallery not found');
    return gallery!;
  }

  app.get('/galleries', async (c) => {
    const creatorId = await myCreatorId(c);
    const [galleries, usedBytes] = await Promise.all([repo.listGalleriesForCreator(creatorId), repo.getGalleryStorage(creatorId)]);
    return c.json({ galleries, storage: { usedBytes, quotaBytes: GALLERY_QUOTA_BYTES } });
  });

  app.post('/galleries', async (c) => {
    const input = await body(c, createGallerySchema);
    const creatorId = await myCreatorId(c);
    if (input.bookingId) {
      const booking = await repo.getBooking(input.bookingId);
      if (!booking || !booking.crew.some((m) => m.creatorId === creatorId)) fail(400, 'You can only link a booking you worked on');
    }
    const at = iso();
    const gallery: Gallery = {
      id: ulid(),
      creatorId,
      title: input.title,
      clientName: input.clientName,
      ...(input.clientEmail ? { clientEmail: input.clientEmail } : {}),
      ...(input.eventDate ? { eventDate: input.eventDate } : {}),
      ...(input.bookingId ? { bookingId: input.bookingId } : {}),
      token: newToken(),
      published: false,
      allowDownloads: true,
      sets: [{ id: 'highlights', name: 'Highlights' }],
      itemCount: 0,
      bytes: 0,
      views: 0,
      downloads: 0,
      createdAt: at,
      updatedAt: at,
    };
    await repo.createGallery(gallery);
    return c.json({ gallery }, 201);
  });

  app.get('/galleries/:id', async (c) => {
    const files = filesOrFail();
    const gallery = await myGallery(c);
    const all = await repo.listGalleryItems(gallery.id);
    // Tidy up uploads that were abandoned, so their reserved storage comes back.
    const cutoff = now().getTime() - STALE_UPLOAD_MS;
    const stale = all.filter((i) => i.status === 'uploading' && Date.parse(i.createdAt) < cutoff);
    for (const item of stale) await removeItem({ ...ctx, files }, gallery, item);
    const [items, favourites, storage] = await Promise.all([
      readyViews(files, all),
      repo.listGalleryFavourites(gallery.id),
      repo.getGalleryStorage(gallery.creatorId),
    ]);
    return c.json({ gallery, items, favourites, storage: { usedBytes: storage, quotaBytes: GALLERY_QUOTA_BYTES } });
  });

  app.put('/galleries/:id', async (c) => {
    const input = await body(c, updateGallerySchema);
    const gallery = await myGallery(c);
    const patch: Record<string, unknown> = { updatedAt: iso() };
    for (const [k, v] of Object.entries(input)) if (v !== undefined) patch[k] = v;
    // An empty string clears an optional setting.
    for (const k of ['clientEmail', 'eventDate', 'accessCode', 'expiresAt'] as const) if (input[k] === '') patch[k] = '';
    if (input.coverItemId) {
      const item = await repo.getGalleryItem(gallery.id, input.coverItemId);
      if (!item || item.status !== 'ready') fail(400, 'Pick a cover photo from this gallery');
    }
    if (input.sets) {
      // Photos in a set that was removed move to the first set.
      const ids = new Set(input.sets.map((s) => s.id));
      const orphans = (await repo.listGalleryItems(gallery.id)).filter((i) => !ids.has(i.setId));
      for (const item of orphans) await repo.putGalleryItem({ ...item, setId: input.sets[0]!.id });
    }
    await repo.updateGallery(gallery.id, patch as GallerySettingsPatch);
    return c.json({ gallery: await repo.getGallery(gallery.id) });
  });

  app.delete('/galleries/:id', async (c) => {
    const files = filesOrFail();
    const gallery = await myGallery(c);
    const items = await repo.listGalleryItems(gallery.id);
    const reserved = items.reduce((sum, i) => sum + i.bytes, 0);
    await files.removePrefix(`galleries/${gallery.id}/`);
    await files.removePrefix(`zips/${gallery.id}/`);
    await repo.deleteGallery(gallery);
    if (reserved) await repo.reserveGalleryStorage(gallery.creatorId, -reserved, GALLERY_QUOTA_BYTES);
    return c.json({ ok: true });
  });

  // Starts an upload: reserves the space, then hands back links for the original file
  // and for the web-size image and thumbnail the browser makes from it.
  app.post('/galleries/:id/items', async (c) => {
    const files = filesOrFail();
    const input = await body(c, addGalleryItemSchema);
    const gallery = await myGallery(c);
    if (!gallery.sets.some((s) => s.id === input.setId)) fail(400, 'Pick a set in this gallery');
    await repo.reserveGalleryStorage(gallery.creatorId, input.bytes, GALLERY_QUOTA_BYTES);
    const item: GalleryItem = {
      galleryId: gallery.id,
      id: ulid(),
      setId: input.setId,
      kind: galleryKindOf(input.contentType)!,
      filename: input.filename,
      contentType: input.contentType,
      bytes: input.bytes,
      ...(input.width ? { width: input.width } : {}),
      ...(input.height ? { height: input.height } : {}),
      status: 'uploading',
      createdAt: iso(),
    };
    await repo.putGalleryItem(item);
    const k = keys(item);
    const [original, web, thumb] = await Promise.all([
      files.uploadUrl(k.original, item.contentType, item.bytes),
      files.uploadUrl(k.web, 'image/jpeg'),
      files.uploadUrl(k.thumb, 'image/jpeg'),
    ]);
    return c.json({ item, upload: { original, web, thumb } }, 201);
  });

  app.post('/galleries/:id/items/:itemId/complete', async (c) => {
    const files = filesOrFail();
    const gallery = await myGallery(c);
    const item = (await repo.getGalleryItem(gallery.id, c.req.param('itemId'))) ?? fail(404, 'Upload not found');
    if (item.status === 'ready') return c.json({ item: await itemView(files, item) });
    const k = keys(item);
    const [original, web, thumb] = await Promise.all([files.size(k.original), files.size(k.web), files.size(k.thumb)]);
    const previewsOk = web !== null && thumb !== null && web <= GALLERY_PREVIEW_MAX_BYTES && thumb <= GALLERY_PREVIEW_MAX_BYTES;
    if (original !== item.bytes || !previewsOk) {
      await removeItem({ ...ctx, files }, gallery, item);
      fail(400, `${item.filename} didn’t finish uploading. Try it again.`);
    }
    const ready: GalleryItem = { ...item, status: 'ready' };
    await repo.putGalleryItem(ready);
    await repo.addGalleryCounters(gallery.id, { itemCount: 1, bytes: item.bytes });
    if (!gallery.coverItemId && item.kind === 'photo') await repo.updateGallery(gallery.id, { coverItemId: item.id, updatedAt: iso() });
    return c.json({ item: await itemView(files, ready) });
  });

  app.put('/galleries/:id/items/:itemId', async (c) => {
    const { setId } = await body(c, moveGalleryItemSchema);
    const gallery = await myGallery(c);
    if (!gallery.sets.some((s) => s.id === setId)) fail(400, 'Pick a set in this gallery');
    const item = (await repo.getGalleryItem(gallery.id, c.req.param('itemId'))) ?? fail(404, 'Photo not found');
    await repo.putGalleryItem({ ...item, setId });
    return c.json({ ok: true });
  });

  app.delete('/galleries/:id/items/:itemId', async (c) => {
    const files = filesOrFail();
    const gallery = await myGallery(c);
    const item = (await repo.getGalleryItem(gallery.id, c.req.param('itemId'))) ?? fail(404, 'Photo not found');
    await removeItem({ ...ctx, files }, gallery, item);
    if (gallery.coverItemId === item.id) await repo.updateGallery(gallery.id, { coverItemId: '', updatedAt: iso() });
    return c.json({ ok: true });
  });

  // Galleries delivering a booking, for everyone on it. The client only sees published ones.
  app.get('/bookings/:id/galleries', async (c) => {
    const { booking, me } = await loadBooking(c);
    const isClient = booking.clientId === me.id;
    const galleries = (await repo.listGalleriesForBooking(booking.id))
      .filter((g) => g.published || !isClient)
      .map((g) => ({ id: g.id, title: g.title, token: g.token, published: g.published, itemCount: g.itemCount, accessCode: isClient ? g.accessCode : undefined }));
    return c.json({ galleries });
  });
}

/** Lets createApp's error handler answer a missing access code with `needsCode`. */
export const isCodeRequired = (err: unknown): err is Error => err instanceof CodeRequired;
