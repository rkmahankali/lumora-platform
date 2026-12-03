import { describe, expect, it } from 'vitest';
import { OCCASIONS } from './domain';
import { directoryOrder, matchPartners, OCCASION_SERVICES, publicPartner, quoteRequestSchema, UK_WIDE, type Partner } from './services';

const P = (id: string, over: Partial<Partner> = {}): Partner => ({
  id, name: id, category: 'makeup', cities: ['London'], blurb: 'x', email: `${id}@p.test`, sponsored: false, enabled: true, verified: false,
  createdAt: '', updatedAt: '', ...over,
});

describe('event services', () => {
  it('lists services for every occasion', () => {
    expect(Object.keys(OCCASION_SERVICES).sort()).toEqual(Object.keys(OCCASIONS).sort());
    expect(OCCASION_SERVICES.pageant).toContain('makeup');
  });

  it('matches up to three local, vetted, well-rated partners per service, ignoring sponsorship', () => {
    const partners = [
      P('a', { rating: 4.2 }),
      P('b', { verified: true, rating: 4.0 }),
      P('c', { sponsored: true, rating: 3 }),
      P('d', { rating: 5, cities: [UK_WIDE] }),
      P('e', { rating: 5, cities: ['Leeds'] }),
      P('f', { rating: 5, enabled: false }),
      P('g', { category: 'catering' }),
    ];
    const [m] = matchPartners(partners, ['makeup'], 'Kew Gardens, Richmond, London TW9');
    expect(m!.partnerIds).toEqual(['b', 'a', 'c']);
    expect(matchPartners(partners, ['makeup'], 'Manchester')[0]!.partnerIds).toEqual(['d']);
    expect(matchPartners(partners, ['venue'], 'London')[0]!.partnerIds).toEqual([]);
  });

  it('puts at most two sponsored listings first in the directory', () => {
    const order = directoryOrder([P('a', { verified: true }), P('s1', { sponsored: true, rating: 4 }), P('s2', { sponsored: true, rating: 3 }), P('s3', { sponsored: true, rating: 1 })]);
    expect(order.map((p) => p.id)).toEqual(['s1', 's2', 'a', 's3']);
  });

  it('hides partner contact details and needs consent before sending', () => {
    expect(publicPartner(P('a', { phone: '1', checksNote: 'SIA 123' }))).not.toHaveProperty('email');
    const base = { categories: ['makeup'], occasion: 'wedding', date: '2026-12-01', place: 'London' };
    expect(quoteRequestSchema.safeParse(base).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ ...base, consent: true }).success).toBe(true);
    expect(quoteRequestSchema.safeParse({ categories: ['makeup'], consent: true }).success).toBe(false);
    expect(quoteRequestSchema.safeParse({ bookingId: 'b1', categories: ['makeup'], consent: true }).success).toBe(true);
  });
});
