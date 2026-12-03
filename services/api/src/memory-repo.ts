import type { Booking, ContentRecord, Creator, Partner, QuoteRequest, Gallery, GalleryItem, GalleryVisitorFavourites, LocationPing, Message, Rating, UserProfile } from '@lumora/shared';
import { ConflictError, matchesFilter, partiesOf, type CreatorFilter, type GalleryCounter, type GallerySettingsPatch, type Party, type Repo } from './repo';

const clone = <T>(v: T): T => structuredClone(v);

export class MemoryRepo implements Repo {
  creators = new Map<string, Creator>();
  users = new Map<string, UserProfile>();
  bookings = new Map<string, Booking>();
  messages = new Map<string, Message[]>();
  locations = new Map<string, Map<string, LocationPing>>();
  ratings = new Map<string, Rating[]>();
  contentVersions: ContentRecord[] = [];
  galleries = new Map<string, Gallery>();
  galleryItems = new Map<string, Map<string, GalleryItem>>();
  galleryFavourites = new Map<string, Map<string, GalleryVisitorFavourites>>();
  galleryStorage = new Map<string, number>();
  partners = new Map<string, Partner>();
  quotes = new Map<string, QuoteRequest>();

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

  // ── client galleries ──
  async createGallery(g: Gallery) {
    if (this.galleries.has(g.id)) throw new ConflictError('Gallery exists');
    this.galleries.set(g.id, clone(g));
  }
  async getGallery(id: string) {
    const g = this.galleries.get(id);
    return g ? clone(g) : null;
  }
  async getGalleryByToken(token: string) {
    const g = [...this.galleries.values()].find((x) => x.token === token);
    return g ? clone(g) : null;
  }
  async updateGallery(id: string, patch: GallerySettingsPatch) {
    const g = this.galleries.get(id);
    if (g) Object.assign(g, clone(patch));
  }
  async listGalleriesForCreator(creatorId: string) {
    return [...this.galleries.values()].filter((g) => g.creatorId === creatorId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(clone);
  }
  async listGalleriesForBooking(bookingId: string) {
    return [...this.galleries.values()].filter((g) => g.bookingId === bookingId).map(clone);
  }
  async deleteGallery(g: Gallery) {
    this.galleries.delete(g.id);
    this.galleryItems.delete(g.id);
    this.galleryFavourites.delete(g.id);
  }
  async addGalleryCounters(id: string, values: Partial<Record<GalleryCounter, number>>) {
    const g = this.galleries.get(id);
    if (g) for (const [k, v] of Object.entries(values)) g[k as GalleryCounter] += v ?? 0;
  }
  async putGalleryItem(item: GalleryItem) {
    if (!this.galleryItems.has(item.galleryId)) this.galleryItems.set(item.galleryId, new Map());
    this.galleryItems.get(item.galleryId)!.set(item.id, clone(item));
  }
  async getGalleryItem(galleryId: string, itemId: string) {
    const it = this.galleryItems.get(galleryId)?.get(itemId);
    return it ? clone(it) : null;
  }
  async listGalleryItems(galleryId: string) {
    return [...(this.galleryItems.get(galleryId)?.values() ?? [])].sort((a, b) => a.id.localeCompare(b.id)).map(clone);
  }
  async deleteGalleryItem(galleryId: string, itemId: string) {
    this.galleryItems.get(galleryId)?.delete(itemId);
  }
  async putGalleryFavourites(galleryId: string, f: GalleryVisitorFavourites) {
    if (!this.galleryFavourites.has(galleryId)) this.galleryFavourites.set(galleryId, new Map());
    this.galleryFavourites.get(galleryId)!.set(f.visitorId, clone(f));
  }
  async getGalleryFavourites(galleryId: string, visitorId: string) {
    const f = this.galleryFavourites.get(galleryId)?.get(visitorId);
    return f ? clone(f) : null;
  }
  async listGalleryFavourites(galleryId: string) {
    return [...(this.galleryFavourites.get(galleryId)?.values() ?? [])].map(clone);
  }
  async getGalleryStorage(creatorId: string) {
    return this.galleryStorage.get(creatorId) ?? 0;
  }
  async reserveGalleryStorage(creatorId: string, bytes: number, quota: number) {
    const used = this.galleryStorage.get(creatorId) ?? 0;
    if (bytes > 0 && used + bytes > quota) throw new ConflictError('Not enough gallery storage left');
    this.galleryStorage.set(creatorId, Math.max(0, used + bytes));
  }

  async putPartner(p: Partner) {
    this.partners.set(p.id, structuredClone(p));
  }
  async getPartner(id: string) {
    return structuredClone(this.partners.get(id) ?? null);
  }
  async listPartners() {
    return [...this.partners.values()].map((p) => structuredClone(p));
  }
  async deletePartner(id: string) {
    this.partners.delete(id);
  }
  async putQuoteRequest(q: QuoteRequest) {
    this.quotes.set(q.id, structuredClone(q));
  }
  async getQuoteRequest(id: string) {
    return structuredClone(this.quotes.get(id) ?? null);
  }
  async listQuoteRequests() {
    return [...this.quotes.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).map((q) => structuredClone(q));
  }
  async listQuoteRequestsForBooking(bookingId: string) {
    return (await this.listQuoteRequests()).filter((q) => q.bookingId === bookingId);
  }
}
