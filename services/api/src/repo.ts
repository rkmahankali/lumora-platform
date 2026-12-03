import type { Booking, ContentRecord, Creator, CrewRole, LocationPing, Message, Rating, UserProfile } from '@lumora/shared';

export interface CreatorFilter {
  city?: string;
  role?: CrewRole;
  q?: string;
}

export class ConflictError extends Error {}

/** Storage port for the API; implemented by DynamoDB in AWS and in memory for local dev and tests. */
export interface Repo {
  listCreators(filter: CreatorFilter): Promise<Creator[]>;
  getCreator(id: string): Promise<Creator | null>;
  getCreators(ids: string[]): Promise<Creator[]>;
  putCreator(creator: Creator): Promise<void>;
  /** Adds to a creator's rating totals without overwriting concurrent changes. */
  addCreatorRating(creatorId: string, score: number): Promise<void>;
  incrementCompleted(creatorIds: string[]): Promise<void>;

  getUser(id: string): Promise<UserProfile | null>;
  putUser(user: UserProfile): Promise<void>;
  addUserRating(userId: string, score: number): Promise<void>;

  createBooking(booking: Booking): Promise<void>;
  getBooking(id: string): Promise<Booking | null>;
  /** Saves `booking` only if the stored version is `booking.version - 1`; throws ConflictError otherwise. */
  updateBooking(booking: Booking): Promise<void>;
  listBookingsForParty(party: Party): Promise<Booking[]>;

  addMessage(message: Message): Promise<void>;
  listMessages(bookingId: string): Promise<Message[]>;

  putLocation(ping: LocationPing): Promise<void>;
  listLocations(bookingId: string): Promise<LocationPing[]>;

  /** Throws ConflictError if this rater already rated this target on this booking. */
  putRating(rating: Rating): Promise<void>;
  listRatings(bookingId: string): Promise<Rating[]>;

  /** The published site content, or null before anything has been published. */
  getContent(): Promise<ContentRecord | null>;
  /** Publishes `record` if the live version is `record.version - 1`; throws ConflictError otherwise. Keeps it in history. */
  saveContent(record: ContentRecord): Promise<void>;
  /** Newest first. */
  listContentVersions(limit: number): Promise<ContentRecord[]>;
  getContentVersion(version: number): Promise<ContentRecord | null>;
}

export type Party = { kind: 'user'; id: string } | { kind: 'creator'; id: string };

export function partiesOf(booking: Booking): Party[] {
  return [{ kind: 'user', id: booking.clientId }, ...booking.crew.map((m) => ({ kind: 'creator' as const, id: m.creatorId }))];
}

export function matchesFilter(c: Creator, f: CreatorFilter): boolean {
  if (f.city && c.city.toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.role && !c.roles.includes(f.role)) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    const haystack = [c.name, c.area, c.bio, ...c.specialties].join(' ').toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  return true;
}
