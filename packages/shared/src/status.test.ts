import { describe, expect, it } from 'vitest';
import type { Booking } from './domain';
import { canTransition, statusFromCrew } from './status';

const booking = (over: Partial<Booking> = {}): Booking => ({
  id: 'b1', clientId: 'u1', clientName: 'Client', occasion: 'wedding', date: '2026-11-01', startTime: '14:00',
  hours: 4, address: 'Kew Gardens', notes: '', status: 'booked', totalPence: 100_000,
  createdAt: '', updatedAt: '', version: 1,
  crew: [
    { creatorId: 'c1', name: 'A', role: 'photographer', hourlyRatePence: 10_000, response: 'accepted' },
    { creatorId: 'c2', name: 'B', role: 'videographer', hourlyRatePence: 10_000, response: 'declined' },
  ],
  ...over,
});

describe('booking status', () => {
  it('confirms once everyone has answered and someone accepted', () => {
    expect(statusFromCrew(booking().crew)).toBe('booked');
    expect(statusFromCrew(booking().crew.map((m) => ({ ...m, response: 'pending' as const })))).toBe('requested');
    expect(statusFromCrew(booking().crew.map((m) => ({ ...m, response: 'declined' as const })))).toBe('declined');
  });

  it('lets accepted crew advance one step at a time', () => {
    expect(canTransition(booking(), { kind: 'creator', creatorId: 'c1' }, 'en_route')).toBe(true);
    expect(canTransition(booking(), { kind: 'creator', creatorId: 'c1' }, 'shooting')).toBe(false);
    expect(canTransition(booking(), { kind: 'creator', creatorId: 'c2' }, 'en_route')).toBe(false);
  });

  it('lets only the client cancel, and only before the shoot starts', () => {
    expect(canTransition(booking(), { kind: 'client', userId: 'u1' }, 'cancelled')).toBe(true);
    expect(canTransition(booking(), { kind: 'client', userId: 'u2' }, 'cancelled')).toBe(false);
    expect(canTransition(booking({ status: 'shooting' }), { kind: 'client', userId: 'u1' }, 'cancelled')).toBe(false);
  });
});
