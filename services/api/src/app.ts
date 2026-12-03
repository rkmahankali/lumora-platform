import {
  canTransition,
  computeQuote,
  createBookingSchema,
  creatorProfileSchema,
  crewResponseSchema,
  decideVerification,
  defaultContentRecord,
  mediaUploadSchema,
  MEDIA_MAX_BYTES,
  siteContentSchema,
  locationSchema,
  messageSchema,
  ratingSchema,
  statusFromCrew,
  statusUpdateSchema,
  updateProfileSchema,
  verificationDecisionSchema,
  verificationSchema,
  type Actor,
  type Booking,
  type Creator,
  type CrewRole,
  type PendingVerification,
  type UserProfile,
} from '@lumora/shared';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ulid } from 'ulid';
import { z } from 'zod';
import { ADMIN_GROUP } from './claims';
import { registerPublicServiceRoutes, registerServiceRoutes } from './event-services';
import { isCodeRequired, registerGalleryRoutes, registerPublicGalleryRoutes, type GalleryFiles } from './galleries';
import { body, fail } from './http';
import { ConflictError, type Repo } from './repo';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /** Cognito groups the user belongs to, e.g. "admins". */
  groups: string[];
}

/** Issues browser upload forms for admin media (S3 presigned POST in AWS, local disk in dev). */
export interface MediaStore {
  createUpload(key: string, contentType: string, maxBytes: number): Promise<{ url: string; fields: Record<string, string>; publicUrl: string }>;
}

export interface AppDeps {
  repo: Repo;
  media?: MediaStore;
  /** Private storage for client galleries; gallery routes answer 409 without it. */
  galleryFiles?: GalleryFiles;
  /** Resolves the signed-in user from the request, or null when anonymous. */
  authenticate: (c: Context) => AuthUser | null;
  now?: () => Date;
}

export type Env = { Variables: { user: AuthUser } };

/** Hides the owning account id from public responses. */
const publicCreator = ({ ownerId: _o, referredBy: _r, referralCode: _c, verification: _v, ...c }: Creator) => c;

const REFERRAL_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newReferralCode(name: string): string {
  const stem = (name.split(/\s+/)[0] ?? 'LUMORA').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'LUMORA';
  const suffix = Array.from({ length: 4 }, () => REFERRAL_ALPHABET[Math.floor(Math.random() * REFERRAL_ALPHABET.length)]).join('');
  return `${stem}-${suffix}`;
}

export function createApp({ repo, media, galleryFiles, authenticate, now = () => new Date() }: AppDeps) {
  const app = new Hono<Env>();
  const iso = () => now().toISOString();

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    if (err instanceof ConflictError) return c.json({ error: err.message }, 409);
    if (isCodeRequired(err)) return c.json({ error: err.message, needsCode: true }, 401);
    console.error(err);
    return c.json({ error: 'Internal error' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Not found' }, 404));

  // ── public ──────────────────────────────────────────────────────────────
  app.get('/health', (c) => c.json({ ok: true }));

  app.get('/creators', async (c) => {
    const role = c.req.query('role') as CrewRole | undefined;
    const creators = await repo.listCreators({ city: c.req.query('city'), role, q: c.req.query('q') });
    creators.sort((a, b) => b.ratingSum / (b.ratingCount || 1) - a.ratingSum / (a.ratingCount || 1));
    return c.json({ creators: creators.map(publicCreator) });
  });

  app.get('/creators/:id', async (c) => {
    const creator = (await repo.getCreator(c.req.param('id'))) ?? fail(404, 'Creator not found');
    return c.json({ creator: publicCreator(creator) });
  });

  // Site and app content. Short cache so admin edits reach open pages within seconds.
  app.get('/content', async (c) => {
    c.header('Cache-Control', 'public, max-age=5');
    const rec = (await repo.getContent()) ?? defaultContentRecord();
    // Content published before a section existed gets that section's defaults filled in.
    const parsed = siteContentSchema.safeParse(rec.content);
    return c.json(parsed.success ? { ...rec, content: parsed.data } : rec);
  });

  registerPublicGalleryRoutes(app, { repo, files: galleryFiles, now });
  registerPublicServiceRoutes(app, { repo, now });

  // ── signed in ───────────────────────────────────────────────────────────
  app.use('*', async (c, next) => {
    const user = authenticate(c) ?? fail(401, 'Sign in required');
    c.set('user', user);
    await next();
  });

  async function loadMe(auth: AuthUser): Promise<UserProfile> {
    const existing = await repo.getUser(auth.id);
    if (existing) return existing;
    const user: UserProfile = { id: auth.id, email: auth.email, name: auth.name, ratingSum: 0, ratingCount: 0, createdAt: iso() };
    await repo.putUser(user);
    return user;
  }

  async function loadBooking(c: Context<Env>) {
    const booking = (await repo.getBooking(c.req.param('id')!)) ?? fail(404, 'Booking not found');
    const me = await loadMe(c.get('user'));
    const isClient = booking.clientId === me.id;
    const member = me.creatorId ? booking.crew.find((m) => m.creatorId === me.creatorId) : undefined;
    if (!isClient && !member) fail(404, 'Booking not found');
    const actor: Actor = isClient ? { kind: 'client', userId: me.id } : { kind: 'creator', creatorId: member!.creatorId };
    return { booking, me, member, actor };
  }

  async function save(booking: Booking, change: Partial<Booking>) {
    const next: Booking = { ...booking, ...change, version: booking.version + 1, updatedAt: iso() };
    await repo.updateBooking(next);
    return next;
  }

  app.get('/me', async (c) => {
    const user = await loadMe(c.get('user'));
    const creator = user.creatorId ? await repo.getCreator(user.creatorId) : null;
    const referrals = creator ? (await repo.listCreators({})).filter((cr) => cr.referredBy === creator.id).length : 0;
    return c.json({ user, creator, referrals, isAdmin: c.get('user').groups.includes(ADMIN_GROUP) });
  });

  app.put('/me', async (c) => {
    const { name } = await body(c, updateProfileSchema);
    const user = { ...(await loadMe(c.get('user'))), name };
    await repo.putUser(user);
    return c.json({ user });
  });

  app.put('/me/creator', async (c) => {
    const { referralCode: code, ...input } = await body(c, creatorProfileSchema);
    const user = await loadMe(c.get('user'));
    const existing = user.creatorId ? await repo.getCreator(user.creatorId) : null;
    let referredBy = existing?.referredBy;
    if (!existing && code) {
      const referrer = (await repo.listCreators({})).find((cr) => cr.referralCode === code.toUpperCase());
      if (!referrer) fail(400, "That referral code isn't valid. Check it, or leave it blank.");
      referredBy = referrer!.id;
    }
    const creator: Creator = {
      ratingSum: 0,
      ratingCount: 0,
      completedBookings: 0,
      verified: false,
      insured: false,
      instantConfirm: false,
      accent: ['#0B0B0C', '#E9B84A'],
      createdAt: iso(),
      verification: { status: 'not_started', dbsRequested: false },
      ...existing,
      ...input,
      referralCode: existing?.referralCode ?? newReferralCode(input.name),
      referredBy,
      id: existing?.id ?? ulid(),
      ownerId: user.id,
    };
    await repo.putCreator(creator);
    if (!user.creatorId) await repo.putUser({ ...user, creatorId: creator.id });
    return c.json({ creator });
  });

  app.post('/me/creator/verification', async (c) => {
    const { legalName, dbs } = await body(c, verificationSchema);
    const user = await loadMe(c.get('user'));
    const creator = (user.creatorId ? await repo.getCreator(user.creatorId) : null) ?? fail(409, 'Create your creator profile first');
    if (creator.verification?.status === 'verified') fail(409, 'You are already verified');
    const updated: Creator = {
      ...creator,
      verification: { status: 'pending', legalName, dbsRequested: dbs, submittedAt: iso() },
    };
    await repo.putCreator(updated);
    return c.json({ creator: updated });
  });

  // ── admin ───────────────────────────────────────────────────────────────
  app.use('/admin/*', async (c, next) => {
    if (!c.get('user').groups.includes(ADMIN_GROUP)) fail(403, 'Admins only');
    await next();
  });

  app.get('/admin/verifications', async (c) => {
    const pending = (await repo.listCreators({})).filter((cr) => cr.verification?.status === 'pending');
    const verifications: PendingVerification[] = pending
      .map((cr) => ({
        creatorId: cr.id,
        name: cr.name,
        city: cr.city,
        roles: cr.roles,
        legalName: cr.verification!.legalName,
        dbsRequested: cr.verification!.dbsRequested,
        submittedAt: cr.verification!.submittedAt,
        portfolioUrl: cr.portfolioUrl,
        instagram: cr.instagram,
      }))
      .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''));
    return c.json({ verifications });
  });

  app.post('/admin/verifications/:creatorId', async (c) => {
    const { decision, note } = await body(c, verificationDecisionSchema);
    const creator = (await repo.getCreator(c.req.param('creatorId'))) ?? fail(404, 'Creator not found');
    if (creator.verification?.status !== 'pending') fail(409, 'This creator has no pending verification');
    const updated = decideVerification(creator, decision, iso(), note);
    await repo.putCreator(updated);
    return c.json({ creator: updated });
  });

  app.put('/admin/content', async (c) => {
    const { content, baseVersion } = await body(c, z.object({ content: siteContentSchema, baseVersion: z.number().int().min(0) }));
    const live = (await repo.getContent())?.version ?? 0;
    if (baseVersion !== live) fail(409, 'Content changed since you opened it. Reload and try again.');
    const record = { content, version: live + 1, updatedAt: iso(), updatedBy: c.get('user').email };
    await repo.saveContent(record);
    return c.json(record);
  });

  app.get('/admin/content/history', async (c) => {
    const versions = (await repo.listContentVersions(30)).map(({ content: _c, ...meta }) => meta);
    return c.json({ versions });
  });

  app.get('/admin/content/history/:version', async (c) => {
    const record = (await repo.getContentVersion(Number(c.req.param('version')))) ?? fail(404, 'Version not found');
    return c.json(record);
  });

  app.post('/admin/media', async (c) => {
    const { filename, contentType } = await body(c, mediaUploadSchema);
    if (!media) fail(409, 'Media uploads are not configured');
    const safe = filename.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(-60) || 'image';
    const key = `media/${now().toISOString().slice(0, 10)}/${ulid()}-${safe}`;
    return c.json(await media!.createUpload(key, contentType, MEDIA_MAX_BYTES));
  });

  app.post('/bookings', async (c) => {
    const input = await body(c, createBookingSchema);
    const me = await loadMe(c.get('user'));
    const creators = await repo.getCreators(input.crew.map((m) => m.creatorId));
    const byId = new Map(creators.map((cr) => [cr.id, cr]));
    const crew = input.crew.map(({ creatorId, role }) => {
      const cr = byId.get(creatorId) ?? fail(400, `Unknown creator ${creatorId}`);
      if (cr.id === me.creatorId) fail(400, 'You cannot book yourself');
      if (!cr.roles.includes(role)) fail(400, `${cr.name} does not offer ${role}`);
      return {
        creatorId,
        role,
        name: cr.name,
        hourlyRatePence: cr.hourlyRatePence,
        // Instant-confirm creators accept automatically; others answer from their app.
        response: cr.instantConfirm ? ('accepted' as const) : ('pending' as const),
      };
    });
    const ts = iso();
    const previous = await repo.listBookingsForParty({ kind: 'user', id: me.id });
    const offers = ((await repo.getContent()) ?? defaultContentRecord()).content.offers;
    const quote = computeQuote({
      offers,
      hourlyRatesPence: crew.map((m) => m.hourlyRatePence),
      hours: input.hours,
      // Cancelled or declined requests don't use up the first-booking offer.
      isFirstBooking: !previous.some((b) => !['cancelled', 'declined'].includes(b.status)),
    });
    const booking: Booking = {
      id: ulid(),
      clientId: me.id,
      clientName: me.name,
      occasion: input.occasion,
      date: input.date,
      startTime: input.startTime,
      hours: input.hours,
      address: input.address,
      notes: input.notes,
      crew,
      status: statusFromCrew(crew),
      subtotalPence: quote.subtotalPence,
      discounts: quote.discounts,
      totalPence: quote.totalPence,
      createdAt: ts,
      updatedAt: ts,
      version: 1,
    };
    await repo.createBooking(booking);
    return c.json({ booking }, 201);
  });

  app.get('/bookings', async (c) => {
    const me = await loadMe(c.get('user'));
    const lists = await Promise.all([
      repo.listBookingsForParty({ kind: 'user', id: me.id }),
      me.creatorId ? repo.listBookingsForParty({ kind: 'creator', id: me.creatorId }) : [],
    ]);
    const unique = new Map(lists.flat().map((b) => [b.id, b]));
    return c.json({ bookings: [...unique.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
  });

  app.get('/bookings/:id', async (c) => {
    const { booking } = await loadBooking(c);
    const [locations, ratings] = await Promise.all([repo.listLocations(booking.id), repo.listRatings(booking.id)]);
    return c.json({ booking, locations, ratings });
  });

  app.post('/bookings/:id/respond', async (c) => {
    const { response } = await body(c, crewResponseSchema);
    const { booking, member } = await loadBooking(c);
    if (!member) fail(403, 'Only invited creators can respond');
    if (booking.status !== 'requested' || member!.response !== 'pending') fail(409, 'This invitation was already answered');
    const crew = booking.crew.map((m) => (m.creatorId === member!.creatorId ? { ...m, response } : m));
    return c.json({ booking: await save(booking, { crew, status: statusFromCrew(crew) }) });
  });

  app.post('/bookings/:id/status', async (c) => {
    const { status } = await body(c, statusUpdateSchema);
    const { booking, actor } = await loadBooking(c);
    if (!canTransition(booking, actor, status)) fail(409, `Cannot move a ${booking.status} booking to ${status}`);
    const updated = await save(booking, { status });
    if (status === 'delivered') {
      await repo.incrementCompleted(booking.crew.filter((m) => m.response === 'accepted').map((m) => m.creatorId));
    }
    return c.json({ booking: updated });
  });

  app.post('/bookings/:id/location', async (c) => {
    const { lat, lng } = await body(c, locationSchema);
    const { booking, member } = await loadBooking(c);
    if (member?.response !== 'accepted') fail(403, 'Only confirmed crew can share location');
    if (!['booked', 'en_route', 'shooting'].includes(booking.status)) fail(409, 'Location sharing has ended');
    const location = { bookingId: booking.id, creatorId: member!.creatorId, lat, lng, updatedAt: iso() };
    await repo.putLocation(location);
    return c.json({ location });
  });

  app.get('/bookings/:id/messages', async (c) => {
    const { booking } = await loadBooking(c);
    return c.json({ messages: await repo.listMessages(booking.id) });
  });

  app.post('/bookings/:id/messages', async (c) => {
    const { body: text } = await body(c, messageSchema);
    const { booking, me, member } = await loadBooking(c);
    const message = {
      bookingId: booking.id,
      id: ulid(),
      senderId: member?.creatorId ?? me.id,
      senderName: member?.name ?? me.name,
      body: text,
      createdAt: iso(),
    };
    await repo.addMessage(message);
    return c.json({ message }, 201);
  });

  app.post('/bookings/:id/ratings', async (c) => {
    const { targetId, score, comment } = await body(c, ratingSchema);
    const { booking, me, actor } = await loadBooking(c);
    if (booking.status !== 'delivered') fail(409, 'You can rate once the booking is delivered');
    const raterId = actor.kind === 'client' ? me.id : actor.creatorId;
    let targetKind: 'creator' | 'client';
    if (actor.kind === 'client') {
      if (!booking.crew.some((m) => m.creatorId === targetId && m.response === 'accepted')) fail(400, 'Rate a creator on this booking');
      targetKind = 'creator';
    } else {
      if (targetId !== booking.clientId) fail(400, 'Creators rate the client');
      targetKind = 'client';
    }
    const rating = { bookingId: booking.id, raterId, targetId, targetKind, score, comment, createdAt: iso() };
    await repo.putRating(rating);
    if (targetKind === 'creator') await repo.addCreatorRating(targetId, score);
    else await repo.addUserRating(targetId, score);
    return c.json({ rating }, 201);
  });

  registerGalleryRoutes(app, { repo, files: galleryFiles, now, loadMe, loadBooking });
  registerServiceRoutes(app, { repo, now, loadMe, loadBooking });

  return app;
}
