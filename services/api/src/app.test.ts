import { DEFAULT_CONTENT, devToken, type Booking, type ContentRecord, type Creator } from '@lumora/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { groupsFromClaim } from './claims';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';
import { loadSeedCreators } from './seed-data';

const CLIENT = devToken('client@example.com', 'Casey Client');
const CREATOR = devToken('creator@example.com', 'Robin Creator');
const OTHER = devToken('other@example.com', 'Other');
const ADMIN = devToken('admin@example.com', 'Ada Admin');

let repo: MemoryRepo;
let app: ReturnType<typeof createApp>;

async function call<T = any>(method: string, path: string, token?: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as T };
}

async function becomeCreator(token: string) {
  const res = await call<{ creator: Creator }>('PUT', '/me/creator', token, {
    name: 'Robin Creator',
    roles: ['photographer', 'videographer'],
    city: 'London',
    hourlyRatePence: 20_000,
  });
  return res.json.creator;
}

const bookingInput = (creatorId: string) => ({
  occasion: 'wedding',
  date: '2026-11-14',
  startTime: '14:00',
  hours: 3,
  address: 'Kew Gardens, London',
  crew: [{ creatorId, role: 'photographer' }],
});

beforeEach(() => {
  repo = new MemoryRepo(loadSeedCreators());
  app = createApp({ repo, authenticate: (c) => devAuthenticate(c, 'Admin@Example.com'), now: () => new Date('2026-10-16T12:00:00Z') });
});

describe('creators', () => {
  it('loads the prototype seed and filters by city and role', async () => {
    const all = await call<{ creators: Creator[] }>('GET', '/creators');
    expect(all.json.creators.length).toBeGreaterThan(40);
    const drone = await call<{ creators: Creator[] }>('GET', '/creators?city=london&role=drone');
    expect(drone.json.creators.length).toBeGreaterThan(0);
    expect(drone.json.creators.every((c) => c.city === 'London' && c.roles.includes('drone'))).toBe(true);
  });

  it('never exposes the owning account id', async () => {
    const creator = await becomeCreator(CREATOR);
    const res = await call('GET', `/creators/${creator.id}`);
    expect(res.json.creator.ownerId).toBeUndefined();
  });
});

describe('creator onboarding', () => {
  it('gives each creator a referral code and records who referred them', async () => {
    const referrer = await becomeCreator(CREATOR);
    expect(referrer.referralCode).toMatch(/^ROBIN-[A-Z2-9]{4}$/);

    const res = await call<{ creator: Creator }>('PUT', '/me/creator', OTHER, {
      name: 'Nia New',
      roles: ['photographer'],
      city: 'Leeds',
      hourlyRatePence: 9_000,
      referralCode: referrer.referralCode!.toLowerCase(),
    });
    expect(res.status).toBe(200);
    expect(res.json.creator.referredBy).toBe(referrer.id);
    expect(res.json.creator.verification?.status).toBe('not_started');
    expect((await call('GET', '/me', CREATOR)).json.referrals).toBe(1);

    // Referral details and verification stay private.
    const pub = await call('GET', `/creators/${res.json.creator.id}`);
    expect(pub.json.creator.referredBy).toBeUndefined();
    expect(pub.json.creator.verification).toBeUndefined();
  });

  it('lets creators turn instant confirm on and off', async () => {
    const creator = await becomeCreator(CREATOR);
    expect(creator.instantConfirm).toBe(false);
    const on = await call<{ creator: Creator }>('PUT', '/me/creator', CREATOR, { name: creator.name, roles: creator.roles, city: creator.city, hourlyRatePence: creator.hourlyRatePence, instantConfirm: true });
    expect(on.json.creator.instantConfirm).toBe(true);
    const booking = await call<{ booking: Booking }>('POST', '/bookings', CLIENT, bookingInput(creator.id));
    expect(booking.json.booking.status).toBe('booked');
  });

  it('rejects an unknown referral code instead of silently dropping it', async () => {
    const res = await call('PUT', '/me/creator', OTHER, { name: 'Nia', roles: ['photographer'], city: 'Leeds', hourlyRatePence: 9_000, referralCode: 'NOPE-0000' });
    expect(res.status).toBe(400);
  });

  it('moves verification to pending once the creator consents', async () => {
    expect((await call('POST', '/me/creator/verification', CREATOR, { legalName: 'Robin Creator', consent: true })).status).toBe(409);
    await becomeCreator(CREATOR);
    expect((await call('POST', '/me/creator/verification', CREATOR, { legalName: 'Robin Creator', consent: false })).status).toBe(400);
    const res = await call<{ creator: Creator }>('POST', '/me/creator/verification', CREATOR, { legalName: 'Robin Creator', dbs: true, consent: true });
    expect(res.json.creator.verification).toMatchObject({ status: 'pending', dbsRequested: true, legalName: 'Robin Creator' });
    expect(res.json.creator.verified).toBe(false);
  });
});

describe('verification review', () => {
  async function submitted(token: string) {
    await becomeCreator(token);
    await call('PUT', '/me/creator', token, {
      name: 'Robin Creator',
      roles: ['photographer'],
      city: 'London',
      hourlyRatePence: 20_000,
      portfolioUrl: 'https://robin.example.com',
      instagram: 'robin.shoots',
    });
    const res = await call<{ creator: Creator }>('POST', '/me/creator/verification', token, { legalName: 'Robin A Creator', dbs: true, consent: true });
    return res.json.creator;
  }

  it('lets only admins see and decide the queue', async () => {
    const creator = await submitted(CREATOR);
    expect((await call('GET', '/admin/verifications')).status).toBe(401);
    expect((await call('GET', '/admin/verifications', CREATOR)).status).toBe(403);
    expect((await call('POST', `/admin/verifications/${creator.id}`, CREATOR, { decision: 'approve' })).status).toBe(403);
    expect((await repo.getCreator(creator.id))!.verified).toBe(false);
  });

  it('lists pending creators and approves them with the Verified badge', async () => {
    const creator = await submitted(CREATOR);
    const queue = await call('GET', '/admin/verifications', ADMIN);
    expect(queue.status).toBe(200);
    expect(queue.json.verifications).toEqual([
      {
        creatorId: creator.id,
        name: 'Robin Creator',
        city: 'London',
        roles: ['photographer'],
        legalName: 'Robin A Creator',
        dbsRequested: true,
        submittedAt: '2026-10-16T12:00:00.000Z',
        portfolioUrl: 'https://robin.example.com',
        instagram: 'robin.shoots',
      },
    ]);

    expect((await call('POST', `/admin/verifications/${creator.id}`, ADMIN, { decision: 'maybe' })).status).toBe(400);
    const res = await call<{ creator: Creator }>('POST', `/admin/verifications/${creator.id}`, ADMIN, { decision: 'approve' });
    expect(res.status).toBe(200);
    expect(res.json.creator.verification).toMatchObject({ status: 'verified', reviewedAt: '2026-10-16T12:00:00.000Z', dbsRequested: true });

    expect((await call('GET', `/creators/${creator.id}`)).json.creator.verified).toBe(true);
    expect((await call('GET', '/admin/verifications', ADMIN)).json.verifications).toEqual([]);
    expect((await call('POST', `/admin/verifications/${creator.id}`, ADMIN, { decision: 'reject' })).status).toBe(409);
  });

  it('rejects with a note and lets the creator resubmit', async () => {
    const creator = await submitted(CREATOR);
    const res = await call<{ creator: Creator }>('POST', `/admin/verifications/${creator.id}`, ADMIN, { decision: 'reject', note: 'ID photo was blurry' });
    expect(res.json.creator.verified).toBe(false);
    expect(res.json.creator.verification).toMatchObject({ status: 'rejected', reviewNote: 'ID photo was blurry' });
    expect((await call('POST', '/admin/verifications/nope', ADMIN, { decision: 'approve' })).status).toBe(404);
    expect((await call('POST', '/me/creator/verification', CREATOR, { legalName: 'Robin A Creator', consent: true })).json.creator.verification.status).toBe('pending');
  });

  it('reads Cognito groups as API Gateway passes them', () => {
    expect(groupsFromClaim('[admins editors]')).toEqual(['admins', 'editors']);
    expect(groupsFromClaim('admins')).toEqual(['admins']);
    expect(groupsFromClaim(['admins'])).toEqual(['admins']);
    expect(groupsFromClaim(undefined)).toEqual([]);
  });
});

describe('site content', () => {
  it('serves defaults publicly, and only admins can publish', async () => {
    const first = await call<ContentRecord>('GET', '/content');
    expect(first.status).toBe(200);
    expect(first.json.version).toBe(0);
    expect(first.json.content.hero.headline).toBe(DEFAULT_CONTENT.hero.headline);

    const edited = { ...DEFAULT_CONTENT, hero: { ...DEFAULT_CONTENT.hero, headline: 'Light for every moment' } };
    expect((await call('PUT', '/admin/content', CLIENT, { content: edited, baseVersion: 0 })).status).toBe(403);
    const published = await call<ContentRecord>('PUT', '/admin/content', ADMIN, { content: edited, baseVersion: 0 });
    expect(published.json).toMatchObject({ version: 1, updatedBy: 'admin@example.com' });
    expect((await call<ContentRecord>('GET', '/content')).json.content.hero.headline).toBe('Light for every moment');

    // A stale editor can't overwrite a newer version.
    expect((await call('PUT', '/admin/content', ADMIN, { content: DEFAULT_CONTENT, baseVersion: 0 })).status).toBe(409);
    const history = await call('GET', '/admin/content/history', ADMIN);
    expect(history.json.versions.map((v: { version: number }) => v.version)).toEqual([1]);
  });

  it('rejects invalid content and unsafe image types', async () => {
    const bad = { ...DEFAULT_CONTENT, hero: { ...DEFAULT_CONTENT.hero, image: 'javascript:alert(1)' } };
    expect((await call('PUT', '/admin/content', ADMIN, { content: bad, baseVersion: 0 })).status).toBe(400);
    expect((await call('POST', '/admin/media', ADMIN, { filename: 'x.svg', contentType: 'image/svg+xml' })).status).toBe(400);
  });

  it('prices bookings with the published offers', async () => {
    const creator = await becomeCreator(CREATOR);
    const content = { ...DEFAULT_CONTENT, offers: { ...DEFAULT_CONTENT.offers, firstBooking: { enabled: true, rate: 0.2, capPence: 50_000 } } };
    await call('PUT', '/admin/content', ADMIN, { content, baseVersion: 0 });
    const res = await call<{ booking: Booking }>('POST', '/bookings', CLIENT, bookingInput(creator.id));
    expect(res.json.booking.discounts).toEqual([{ code: 'FIRST20', label: '20% off your first booking', amountPence: 12_000 }]);
    expect(res.json.booking.totalPence).toBe(48_000);
  });
});

describe('auth', () => {
  it('requires sign-in for bookings', async () => {
    expect((await call('GET', '/bookings')).status).toBe(401);
  });
});

describe('booking lifecycle', () => {
  it('runs request → accept → en route → shooting → editing → delivered → two-way ratings', async () => {
    const creator = await becomeCreator(CREATOR);

    const created = await call<{ booking: Booking }>('POST', '/bookings', CLIENT, bookingInput(creator.id));
    expect(created.status).toBe(201);
    const id = created.json.booking.id;
    expect(created.json.booking.status).toBe('requested');
    // First booking: 15% off, capped at £75.
    expect(created.json.booking.subtotalPence).toBe(60_000);
    expect(created.json.booking.totalPence).toBe(52_500);

    // The creator sees the invitation; strangers cannot.
    expect((await call<{ bookings: Booking[] }>('GET', '/bookings', CREATOR)).json.bookings.map((b) => b.id)).toEqual([id]);
    expect((await call('GET', `/bookings/${id}`, OTHER)).status).toBe(404);

    expect((await call('POST', `/bookings/${id}/respond`, CREATOR, { response: 'accepted' })).json.booking.status).toBe('booked');

    expect((await call('POST', `/bookings/${id}/status`, CREATOR, { status: 'shooting' })).status).toBe(409);
    for (const status of ['en_route', 'shooting', 'editing', 'delivered']) {
      if (status === 'en_route') {
        await call('POST', `/bookings/${id}/status`, CREATOR, { status });
        const loc = await call('POST', `/bookings/${id}/location`, CREATOR, { lat: 51.4787, lng: -0.2956 });
        expect(loc.status).toBe(200);
        continue;
      }
      const res = await call('POST', `/bookings/${id}/status`, CREATOR, { status });
      expect(res.json.booking.status).toBe(status);
    }

    const detail = await call('GET', `/bookings/${id}`, CLIENT);
    expect(detail.json.locations).toHaveLength(1);

    await call('POST', `/bookings/${id}/messages`, CLIENT, { body: 'Thank you!' });
    expect((await call('GET', `/bookings/${id}/messages`, CREATOR)).json.messages[0].body).toBe('Thank you!');

    expect((await call('POST', `/bookings/${id}/ratings`, CLIENT, { targetId: creator.id, score: 5 })).status).toBe(201);
    expect((await call('POST', `/bookings/${id}/ratings`, CLIENT, { targetId: creator.id, score: 5 })).status).toBe(409);
    const clientId = detail.json.booking.clientId;
    expect((await call('POST', `/bookings/${id}/ratings`, CREATOR, { targetId: clientId, score: 4 })).status).toBe(201);

    const after = (await repo.getCreator(creator.id))!;
    expect(after).toMatchObject({ ratingSum: 5, ratingCount: 1, completedBookings: 1 });
    expect((await repo.getUser(clientId))!).toMatchObject({ ratingSum: 4, ratingCount: 1 });
  });

  it('auto-confirms instant-confirm creators and rejects bad crews', async () => {
    const seeded = (await repo.listCreators({})).find((c) => c.instantConfirm && c.roles.includes('photographer'))!;
    const res = await call('POST', '/bookings', CLIENT, bookingInput(seeded.id));
    expect(res.json.booking.status).toBe('booked');

    const tooBig = { ...bookingInput(seeded.id), crew: Array.from({ length: 6 }, (_, i) => ({ creatorId: `x${i}`, role: 'photographer' })) };
    expect((await call('POST', '/bookings', CLIENT, tooBig)).status).toBe(400);

    const creator = await becomeCreator(CREATOR);
    expect((await call('POST', '/bookings', CREATOR, bookingInput(creator.id))).status).toBe(400);
  });

  it('only gives the first-booking offer once', async () => {
    const creator = await becomeCreator(CREATOR);
    const first = await call('POST', '/bookings', CLIENT, bookingInput(creator.id));
    const second = await call('POST', '/bookings', CLIENT, bookingInput(creator.id));
    expect(first.json.booking.discounts.map((d: { code: string }) => d.code)).toEqual(['FIRST15']);
    expect(second.json.booking.discounts).toEqual([]);
    expect(second.json.booking.totalPence).toBe(60_000);
  });

  it('lets the client cancel before the shoot but not after', async () => {
    const creator = await becomeCreator(CREATOR);
    const { json } = await call('POST', '/bookings', CLIENT, bookingInput(creator.id));
    expect((await call('POST', `/bookings/${json.booking.id}/status`, CREATOR, { status: 'cancelled' })).status).toBe(409);
    expect((await call('POST', `/bookings/${json.booking.id}/status`, CLIENT, { status: 'cancelled' })).json.booking.status).toBe(
      'cancelled',
    );
  });
});
