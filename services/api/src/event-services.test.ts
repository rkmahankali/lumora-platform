import { devToken, type Booking, type Creator, type Partner } from '@lumora/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { devAuthenticate } from './dev-auth';
import { MemoryRepo } from './memory-repo';

const ADMIN = devToken('admin@example.com', 'Ada Admin');
const CLIENT = devToken('client@example.com', 'Casey Client');
const OTHER = devToken('other@example.com', 'Other');
const CREATOR = devToken('creator@example.com', 'Robin Creator');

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

const partner = (over: Record<string, unknown> = {}) => ({
  name: 'Glow Studio',
  category: 'makeup',
  cities: ['London'],
  blurb: 'Bridal and pageant makeup artists across London.',
  email: 'hello@glow.test',
  phone: '020 7946 0000',
  checksNote: 'Insurance checked 01/12/2026',
  verified: true,
  rating: 4.8,
  ...over,
});

async function addPartner(over: Record<string, unknown> = {}) {
  const res = await call<{ partner: Partner }>('POST', '/admin/partners', ADMIN, partner(over));
  expect(res.status).toBe(201);
  return res.json.partner;
}

async function makeBooking() {
  const creator = (await call<{ creator: Creator }>('PUT', '/me/creator', CREATOR, { name: 'Robin', roles: ['photographer'], city: 'London', hourlyRatePence: 10_000 })).json.creator;
  return (
    await call<{ booking: Booking }>('POST', '/bookings', CLIENT, {
      occasion: 'pageant',
      date: '2026-12-12',
      startTime: '18:00',
      hours: 4,
      address: 'Troxy, Commercial Road, London E1',
      crew: [{ creatorId: creator.id, role: 'photographer' }],
    })
  ).json.booking;
}

beforeEach(() => {
  repo = new MemoryRepo([]);
  app = createApp({ repo, authenticate: (c) => devAuthenticate(c, 'admin@example.com'), now: () => new Date('2026-12-03T12:00:00Z') });
});

describe('partners', () => {
  it('only admins can manage partners', async () => {
    expect((await call('POST', '/admin/partners', CLIENT, partner())).status).toBe(403);
    expect((await call('POST', '/admin/partners', ADMIN, { ...partner(), category: 'florist' })).status).toBe(400);
  });

  it('lists enabled partners publicly without contact details, sponsored first', async () => {
    await addPartner();
    await addPartner({ name: 'Paid Looks', sponsored: true, verified: false, rating: 3 });
    await addPartner({ name: 'Hidden', enabled: false });
    const res = await call<{ partners: Partner[] }>('GET', '/partners');
    expect(res.json.partners.map((p) => p.name)).toEqual(['Paid Looks', 'Glow Studio']);
    expect(JSON.stringify(res.json)).not.toContain('hello@glow.test');
    expect(JSON.stringify(res.json)).not.toContain('Insurance checked');
    expect(JSON.stringify(res.json)).not.toContain('020 7946');
  });

  it('edits and removes partners', async () => {
    const p = await addPartner();
    const edited = await call<{ partner: Partner }>('PUT', `/admin/partners/${p.id}`, ADMIN, partner({ priceFrom: 'From £120' }));
    expect(edited.json.partner).toMatchObject({ id: p.id, priceFrom: 'From £120', createdAt: p.createdAt });
    await call('DELETE', `/admin/partners/${p.id}`, ADMIN);
    expect((await call('GET', '/partners')).json.partners).toHaveLength(0);
  });
});

describe('quote requests', () => {
  it('needs consent', async () => {
    const res = await call('POST', '/quotes', CLIENT, { categories: ['makeup'], occasion: 'wedding', date: '2026-12-12', place: 'London' });
    expect(res.status).toBe(400);
  });

  it('matches partners from a booking and shows the client who it went to', async () => {
    const local = await addPartner();
    await addPartner({ name: 'Leeds Looks', cities: ['Leeds'] });
    await addPartner({ name: 'Secure Co', category: 'staff-security', cities: ['UK-wide'] });
    const booking = await makeBooking();
    const res = await call('POST', '/quotes', CLIENT, { bookingId: booking.id, categories: ['makeup', 'staff-security', 'venue'], consent: true, phone: '07700 900123' });
    expect(res.status).toBe(201);
    expect(res.json.quote).toMatchObject({ occasion: 'pageant', date: '2026-12-12', place: booking.address, status: 'new' });
    expect(res.json.quote.matches).toEqual([
      { category: 'makeup', partners: ['Glow Studio'] },
      { category: 'staff-security', partners: ['Secure Co'] },
      { category: 'venue', partners: [] },
    ]);
    const stored = (await repo.listQuoteRequests())[0]!;
    expect(stored.matches[0]!.partnerIds).toEqual([local.id]);
    expect(stored).toMatchObject({ email: 'client@example.com', phone: '07700 900123', consentAt: '2026-12-03T12:00:00.000Z' });

    const mine = await call('GET', `/bookings/${booking.id}/quotes`, CLIENT);
    expect(mine.json.quotes).toHaveLength(1);
    expect(JSON.stringify(mine.json)).not.toContain('hello@glow.test');
    // Asking again only sends the services not yet requested.
    expect((await call('POST', '/quotes', CLIENT, { bookingId: booking.id, categories: ['makeup'], consent: true })).status).toBe(409);
    const more = await call('POST', '/quotes', CLIENT, { bookingId: booking.id, categories: ['makeup', 'decor'], consent: true });
    expect(more.json.quote.categories).toEqual(['decor']);
  });

  it('keeps booking requests to the booking’s client', async () => {
    const booking = await makeBooking();
    expect((await call('POST', '/quotes', OTHER, { bookingId: booking.id, categories: ['makeup'], consent: true })).status).toBe(404);
    expect((await call('GET', `/bookings/${booking.id}/quotes`, CREATOR)).json.quotes).toEqual([]);
  });

  it('lands in the admin inbox with partner contacts, and can be marked as sent', async () => {
    await addPartner();
    await call('POST', '/quotes', CLIENT, { categories: ['makeup'], occasion: 'wedding', date: '2026-12-20', place: 'Hackney, London', notes: 'Bride plus 4', consent: true });
    expect((await call('GET', '/admin/quotes', CLIENT)).status).toBe(403);
    const inbox = await call('GET', '/admin/quotes', ADMIN);
    expect(inbox.json.quotes).toHaveLength(1);
    expect(inbox.json.partners[0].email).toBe('hello@glow.test');
    const q = inbox.json.quotes[0];
    const upd = await call('PUT', `/admin/quotes/${q.id}`, ADMIN, { status: 'forwarded', adminNote: 'Emailed Glow 3 Dec' });
    expect(upd.json.quote).toMatchObject({ status: 'forwarded', adminNote: 'Emailed Glow 3 Dec' });
  });
});
