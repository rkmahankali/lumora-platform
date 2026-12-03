import type { Booking, ContentRecord, Creator, LocationPing, Message, Rating, UserProfile } from '@lumora/shared';
import { ConflictError, matchesFilter, partiesOf, type CreatorFilter, type Party, type Repo } from './repo';

const clone = <T>(v: T): T => structuredClone(v);

export class MemoryRepo implements Repo {
  creators = new Map<string, Creator>();
  users = new Map<string, UserProfile>();
  bookings = new Map<string, Booking>();
  messages = new Map<string, Message[]>();
  locations = new Map<string, Map<string, LocationPing>>();
  ratings = new Map<string, Rating[]>();
  contentVersions: ContentRecord[] = [];

  constructor(seed: Creator[] = []) {
    seed.forEach((c) => this.creators.set(c.id, clone(c)));
  }

  async listCreators(filter: CreatorFilter) {
    return [...this.creators.values()].filter((c) => matchesFilter(c, filter)).map(clone);
  }
  async getCreator(id: string) {
    const c = this.creators.get(id);
    return c ? clone(c) : null;
  }
  async getCreators(ids: string[]) {
    return ids.flatMap((id) => (this.creators.has(id) ? [clone(this.creators.get(id)!)] : []));
  }
  async putCreator(creator: Creator) {
    this.creators.set(creator.id, clone(creator));
  }
  async addCreatorRating(creatorId: string, score: number) {
    const c = this.creators.get(creatorId);
    if (c) {
      c.ratingSum += score;
      c.ratingCount += 1;
    }
  }
  async incrementCompleted(creatorIds: string[]) {
    creatorIds.forEach((id) => {
      const c = this.creators.get(id);
      if (c) c.completedBookings += 1;
    });
  }

  async getUser(id: string) {
    const u = this.users.get(id);
    return u ? clone(u) : null;
  }
  async putUser(user: UserProfile) {
    this.users.set(user.id, clone(user));
  }
  async addUserRating(userId: string, score: number) {
    const u = this.users.get(userId);
    if (u) {
      u.ratingSum += score;
      u.ratingCount += 1;
    }
  }

  async createBooking(booking: Booking) {
    this.bookings.set(booking.id, clone(booking));
  }
  async getBooking(id: string) {
    const b = this.bookings.get(id);
    return b ? clone(b) : null;
  }
  async updateBooking(booking: Booking) {
    const current = this.bookings.get(booking.id);
    if (!current || current.version !== booking.version - 1) throw new ConflictError('Booking changed, retry');
    this.bookings.set(booking.id, clone(booking));
  }
  async listBookingsForParty(party: Party) {
    return [...this.bookings.values()]
      .filter((b) => partiesOf(b).some((p) => p.kind === party.kind && p.id === party.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(clone);
  }

  async addMessage(message: Message) {
    const list = this.messages.get(message.bookingId) ?? [];
    list.push(clone(message));
    this.messages.set(message.bookingId, list);
  }
  async listMessages(bookingId: string) {
    return clone(this.messages.get(bookingId) ?? []);
  }

  async putLocation(ping: LocationPing) {
    const map = this.locations.get(ping.bookingId) ?? new Map();
    map.set(ping.creatorId, clone(ping));
    this.locations.set(ping.bookingId, map);
  }
  async listLocations(bookingId: string) {
    return [...(this.locations.get(bookingId)?.values() ?? [])].map(clone);
  }

  async putRating(rating: Rating) {
    const list = this.ratings.get(rating.bookingId) ?? [];
    if (list.some((r) => r.raterId === rating.raterId && r.targetId === rating.targetId)) {
      throw new ConflictError('Already rated');
    }
    list.push(clone(rating));
    this.ratings.set(rating.bookingId, list);
  }
  async listRatings(bookingId: string) {
    return clone(this.ratings.get(bookingId) ?? []);
  }

  async getContent() {
    const live = this.contentVersions.at(-1);
    return live ? clone(live) : null;
  }
  async saveContent(record: ContentRecord) {
    const current = this.contentVersions.at(-1)?.version ?? 0;
    if (record.version !== current + 1) throw new ConflictError('Content changed since you opened it. Reload and try again.');
    this.contentVersions.push(clone(record));
  }
  async listContentVersions(limit: number) {
    return this.contentVersions.slice(-limit).reverse().map(clone);
  }
  async getContentVersion(version: number) {
    const v = this.contentVersions.find((r) => r.version === version);
    return v ? clone(v) : null;
  }
}
