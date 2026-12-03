import {
  directoryOrder,
  matchPartners,
  partnerSchema,
  publicPartner,
  quoteRequestSchema,
  quoteUpdateSchema,
  type Booking,
  type Partner,
  type QuoteRequest,
  type UserProfile,
} from '@lumora/shared';
import type { Context, Hono } from 'hono';
import { ulid } from 'ulid';
import type { AuthUser, Env } from './app';
import { body, fail } from './http';
import type { Repo } from './repo';

interface Ctx {
  repo: Repo;
  now: () => Date;
}

/** Lumora Partners directory, open to everyone. */
export function registerPublicServiceRoutes(app: Hono<Env>, { repo }: Ctx) {
  app.get('/partners', async (c) => {
    c.header('Cache-Control', 'public, max-age=30');
    const partners = (await repo.listPartners()).filter((p) => p.enabled);
    return c.json({ partners: directoryOrder(partners.map(publicPartner), Number.MAX_SAFE_INTEGER) });
  });
}

interface SignedInCtx extends Ctx {
  loadMe: (auth: AuthUser) => Promise<UserProfile>;
  loadBooking: (c: Context<Env>) => Promise<{ booking: Booking; me: UserProfile }>;
}

/** What a customer sees of their request: who it went to, but not partner contact details. */
function customerView(q: QuoteRequest, partners: Map<string, Partner>) {
  const { matches, adminNote: _n, ...rest } = q;
  return { ...rest, matches: matches.map((m) => ({ category: m.category, partners: m.partnerIds.flatMap((id) => (partners.has(id) ? [partners.get(id)!.name] : [])) })) };
}

export function registerServiceRoutes(app: Hono<Env>, { repo, now, loadMe, loadBooking }: SignedInCtx) {
  const iso = () => now().toISOString();
  const partnerMap = async () => new Map((await repo.listPartners()).map((p) => [p.id, p]));

  // A customer asks for quotes, from their booking or from the services directory.
  app.post('/quotes', async (c) => {
    const input = await body(c, quoteRequestSchema);
    const me = await loadMe(c.get('user'));
    let event: { occasion: QuoteRequest['occasion']; date: string; place: string };
    let categories = [...new Set(input.categories)];
    if (input.bookingId) {
      const booking = await repo.getBooking(input.bookingId);
      if (!booking || booking.clientId !== me.id) fail(404, 'Booking not found');
      event = { occasion: booking!.occasion, date: booking!.date, place: booking!.address };
      // Asking again for a service already requested on this booking does nothing.
      const asked = new Set((await repo.listQuoteRequestsForBooking(booking!.id)).flatMap((q) => q.categories));
      categories = categories.filter((k) => !asked.has(k));
      if (!categories.length) fail(409, 'You have already asked for quotes for these services');
    } else {
      event = { occasion: input.occasion!, date: input.date!, place: input.place! };
    }
    const partners = await repo.listPartners();
    const at = iso();
    const quote: QuoteRequest = {
      id: ulid(),
      userId: me.id,
      name: me.name,
      email: me.email,
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.bookingId ? { bookingId: input.bookingId } : {}),
      ...event,
      categories,
      notes: input.notes,
      matches: matchPartners(partners, categories, event.place),
      status: 'new',
      consentAt: at,
      createdAt: at,
      updatedAt: at,
    };
    await repo.putQuoteRequest(quote);
    return c.json({ quote: customerView(quote, new Map(partners.map((p) => [p.id, p]))) }, 201);
  });

  // The client's quote requests for their booking.
  app.get('/bookings/:id/quotes', async (c) => {
    const { booking, me } = await loadBooking(c);
    if (booking.clientId !== me.id) return c.json({ quotes: [] });
    const [quotes, partners] = await Promise.all([repo.listQuoteRequestsForBooking(booking.id), partnerMap()]);
    return c.json({ quotes: quotes.map((q) => customerView(q, partners)) });
  });

  // ── admin: partners and the quote inbox (behind the /admin/* guard in createApp) ──
  app.get('/admin/partners', async (c) => c.json({ partners: (await repo.listPartners()).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)) }));

  app.post('/admin/partners', async (c) => {
    const input = await body(c, partnerSchema);
    const at = iso();
    const partner: Partner = { ...input, website: input.website || undefined, id: ulid(), createdAt: at, updatedAt: at };
    await repo.putPartner(partner);
    return c.json({ partner }, 201);
  });

  app.put('/admin/partners/:id', async (c) => {
    const input = await body(c, partnerSchema);
    const existing = (await repo.getPartner(c.req.param('id'))) ?? fail(404, 'Partner not found');
    const partner: Partner = { ...input, website: input.website || undefined, id: existing.id, createdAt: existing.createdAt, updatedAt: iso() };
    await repo.putPartner(partner);
    return c.json({ partner });
  });

  app.delete('/admin/partners/:id', async (c) => {
    await repo.deletePartner(c.req.param('id'));
    return c.json({ ok: true });
  });

  app.get('/admin/quotes', async (c) => {
    const [quotes, partners] = await Promise.all([repo.listQuoteRequests(), repo.listPartners()]);
    return c.json({ quotes, partners });
  });

  app.put('/admin/quotes/:id', async (c) => {
    const input = await body(c, quoteUpdateSchema);
    const quote = (await repo.getQuoteRequest(c.req.param('id'))) ?? fail(404, 'Request not found');
    const next: QuoteRequest = { ...quote, ...(input.status ? { status: input.status } : {}), ...(input.adminNote !== undefined ? { adminNote: input.adminNote } : {}), updatedAt: iso() };
    await repo.putQuoteRequest(next);
    return c.json({ quote: next });
  });
}
