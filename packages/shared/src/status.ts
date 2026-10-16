import type { Booking, BookingStatus, CrewMember } from './domain';

/** Statuses an accepted crew member may move a booking to, keyed by the current status. */
const CREW_TRANSITIONS: Partial<Record<BookingStatus, BookingStatus>> = {
  booked: 'en_route',
  en_route: 'shooting',
  shooting: 'editing',
  editing: 'delivered',
};

export type Actor = { kind: 'client'; userId: string } | { kind: 'creator'; creatorId: string };

export function nextCrewStatus(status: BookingStatus): BookingStatus | undefined {
  return CREW_TRANSITIONS[status];
}

export function canTransition(booking: Booking, actor: Actor, to: BookingStatus): boolean {
  if (actor.kind === 'client') {
    return booking.clientId === actor.userId && to === 'cancelled' && ['requested', 'booked'].includes(booking.status);
  }
  const member = booking.crew.find((m) => m.creatorId === actor.creatorId);
  return member?.response === 'accepted' && CREW_TRANSITIONS[booking.status] === to;
}

/**
 * Derives the booking status after crew responses change. A booking is confirmed once every
 * creator has answered and at least one accepted; it is declined if everyone declined.
 */
export function statusFromCrew(crew: CrewMember[]): BookingStatus {
  if (crew.some((m) => m.response === 'pending')) return 'requested';
  return crew.some((m) => m.response === 'accepted') ? 'booked' : 'declined';
}

export function isActive(status: BookingStatus): boolean {
  return ['en_route', 'shooting'].includes(status);
}

export function isFinal(status: BookingStatus): boolean {
  return ['delivered', 'declined', 'cancelled'].includes(status);
}
