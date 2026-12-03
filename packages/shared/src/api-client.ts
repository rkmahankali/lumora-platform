import type {
  Booking,
  BookingStatus,
  CreateBookingInput,
  Creator,
  CreatorProfileInput,
  CrewRole,
  LocationPing,
  Message,
  PendingVerification,
  Rating,
  UserProfile,
  VerificationDecision,
  VerificationInput,
} from './domain';
import type { ContentRecord, SiteContent } from './content';
import type {
  AddGalleryItemInput,
  CreateGalleryInput,
  Gallery,
  GalleryItem,
  GalleryItemView,
  GalleryStorage,
  GalleryVisitorFavourites,
  PublicGallery,
  UpdateGalleryInput,
} from './gallery';
import type { Partner, PartnerInput, PublicPartner, QuoteRequest, QuoteRequestInput, ServiceCategory } from './services';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** For a client gallery: the visitor must enter (the right) access code. */
    public needsCode = false,
  ) {
    super(message);
  }
}

/** A gallery the client can open from their booking. */
export interface BookingGallery {
  id: string;
  title: string;
  token: string;
  published: boolean;
  itemCount: number;
  accessCode?: string;
}

/** A quote request as the customer sees it: the partner names it went to, not their contacts. */
export interface CustomerQuote extends Omit<QuoteRequest, 'matches' | 'adminNote'> {
  matches: { category: ServiceCategory; partners: string[] }[];
}

export interface GalleryDetail {
  gallery: Gallery;
  items: GalleryItemView[];
  favourites: GalleryVisitorFavourites[];
  storage: GalleryStorage;
}

export interface CreatorQuery {
  city?: string;
  role?: CrewRole;
  q?: string;
}

export interface BookingDetail {
  booking: Booking;
  locations: LocationPing[];
  ratings: Rating[];
}

export interface Me {
  user: UserProfile;
  creator: Creator | null;
  /** How many creators joined with this user's referral code. */
  referrals: number;
  isAdmin?: boolean;
}

/** Typed client for the Lumora HTTP API, shared by the web and mobile apps. */
export class LumoraApi {
  constructor(
    private baseUrl: string,
    private getToken: () => Promise<string | null>,
  ) {}

  listCreators(query: CreatorQuery = {}) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][]);
    return this.req<{ creators: Creator[] }>('GET', `/creators?${qs}`);
  }
  getCreator(id: string) {
    return this.req<{ creator: Creator }>('GET', `/creators/${encodeURIComponent(id)}`);
  }

  me() {
    return this.req<Me>('GET', '/me');
  }
  updateMe(name: string) {
    return this.req<{ user: UserProfile }>('PUT', '/me', { name });
  }
  saveCreatorProfile(input: CreatorProfileInput) {
    return this.req<{ creator: Creator }>('PUT', '/me/creator', input);
  }
  submitVerification(input: VerificationInput) {
    return this.req<{ creator: Creator }>('POST', '/me/creator/verification', input);
  }

  getContent() {
    return this.req<ContentRecord>('GET', '/content');
  }
  publishContent(content: SiteContent, baseVersion: number) {
    return this.req<ContentRecord>('PUT', '/admin/content', { content, baseVersion });
  }
  contentHistory() {
    return this.req<{ versions: Omit<ContentRecord, 'content'>[] }>('GET', '/admin/content/history');
  }
  contentVersion(version: number) {
    return this.req<ContentRecord>('GET', `/admin/content/history/${version}`);
  }
  createMediaUpload(filename: string, contentType: string) {
    return this.req<{ url: string; fields: Record<string, string>; publicUrl: string }>('POST', '/admin/media', { filename, contentType });
  }

  listPendingVerifications() {
    return this.req<{ verifications: PendingVerification[] }>('GET', '/admin/verifications');
  }
  reviewVerification(creatorId: string, decision: VerificationDecision, note?: string) {
    return this.req<{ creator: Creator }>('POST', `/admin/verifications/${encodeURIComponent(creatorId)}`, { decision, note });
  }

  createBooking(input: CreateBookingInput) {
    return this.req<{ booking: Booking }>('POST', '/bookings', input);
  }
  listBookings() {
    return this.req<{ bookings: Booking[] }>('GET', '/bookings');
  }
  getBooking(id: string) {
    return this.req<BookingDetail>('GET', `/bookings/${id}`);
  }
  respond(id: string, response: 'accepted' | 'declined') {
    return this.req<{ booking: Booking }>('POST', `/bookings/${id}/respond`, { response });
  }
  setStatus(id: string, status: BookingStatus) {
    return this.req<{ booking: Booking }>('POST', `/bookings/${id}/status`, { status });
  }
  shareLocation(id: string, lat: number, lng: number) {
    return this.req<{ location: LocationPing }>('POST', `/bookings/${id}/location`, { lat, lng });
  }
  listMessages(id: string) {
    return this.req<{ messages: Message[] }>('GET', `/bookings/${id}/messages`);
  }
  sendMessage(id: string, body: string) {
    return this.req<{ message: Message }>('POST', `/bookings/${id}/messages`, { body });
  }
  rate(id: string, targetId: string, score: number, comment = '') {
    return this.req<{ rating: Rating }>('POST', `/bookings/${id}/ratings`, { targetId, score, comment });
  }

  // ── Event services from Lumora Partners ──
  listPartners() {
    return this.req<{ partners: PublicPartner[] }>('GET', '/partners');
  }
  requestQuotes(input: QuoteRequestInput) {
    return this.req<{ quote: CustomerQuote }>('POST', '/quotes', input);
  }
  bookingQuotes(bookingId: string) {
    return this.req<{ quotes: CustomerQuote[] }>('GET', `/bookings/${encodeURIComponent(bookingId)}/quotes`);
  }
  adminPartners() {
    return this.req<{ partners: Partner[] }>('GET', '/admin/partners');
  }
  savePartner(input: PartnerInput, id?: string) {
    return this.req<{ partner: Partner }>(id ? 'PUT' : 'POST', id ? `/admin/partners/${encodeURIComponent(id)}` : '/admin/partners', input);
  }
  deletePartner(id: string) {
    return this.req<{ ok: true }>('DELETE', `/admin/partners/${encodeURIComponent(id)}`);
  }
  adminQuotes() {
    return this.req<{ quotes: QuoteRequest[]; partners: Partner[] }>('GET', '/admin/quotes');
  }
  updateQuote(id: string, input: { status?: QuoteRequest['status']; adminNote?: string }) {
    return this.req<{ quote: QuoteRequest }>('PUT', `/admin/quotes/${encodeURIComponent(id)}`, input);
  }

  // ── Client galleries (creator side) ──
  listGalleries() {
    return this.req<{ galleries: Gallery[]; storage: GalleryStorage }>('GET', '/galleries');
  }
  createGallery(input: CreateGalleryInput) {
    return this.req<{ gallery: Gallery }>('POST', '/galleries', input);
  }
  getGallery(id: string) {
    return this.req<GalleryDetail>('GET', `/galleries/${encodeURIComponent(id)}`);
  }
  updateGallery(id: string, input: UpdateGalleryInput) {
    return this.req<{ gallery: Gallery }>('PUT', `/galleries/${encodeURIComponent(id)}`, input);
  }
  deleteGallery(id: string) {
    return this.req<{ ok: true }>('DELETE', `/galleries/${encodeURIComponent(id)}`);
  }
  startGalleryUpload(id: string, input: AddGalleryItemInput) {
    return this.req<{ item: GalleryItem; upload: { original: string; web: string; thumb: string } }>('POST', `/galleries/${encodeURIComponent(id)}/items`, input);
  }
  completeGalleryUpload(id: string, itemId: string) {
    return this.req<{ item: GalleryItemView }>('POST', `/galleries/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}/complete`);
  }
  moveGalleryItem(id: string, itemId: string, setId: string) {
    return this.req<{ ok: true }>('PUT', `/galleries/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`, { setId });
  }
  deleteGalleryItem(id: string, itemId: string) {
    return this.req<{ ok: true }>('DELETE', `/galleries/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`);
  }
  bookingGalleries(bookingId: string) {
    return this.req<{ galleries: BookingGallery[] }>('GET', `/bookings/${encodeURIComponent(bookingId)}/galleries`);
  }

  // ── Client galleries (the share link; no sign-in) ──
  openGallery(token: string, code?: string, visit = false) {
    return this.pub<{ gallery: PublicGallery }>('GET', `/g/${encodeURIComponent(token)}${visit ? '?visit=1' : ''}`, code);
  }
  galleryDownload(token: string, itemId: string, code?: string) {
    return this.pub<{ url: string }>('GET', `/g/${encodeURIComponent(token)}/items/${encodeURIComponent(itemId)}/download`, code);
  }
  galleryFavourites(token: string, email: string, code?: string) {
    return this.pub<{ itemIds: string[] }>('GET', `/g/${encodeURIComponent(token)}/favourites?email=${encodeURIComponent(email)}`, code);
  }
  setGalleryFavourite(token: string, input: { name: string; email: string; itemId: string; on: boolean }, code?: string) {
    return this.pub<{ itemIds: string[] }>('POST', `/g/${encodeURIComponent(token)}/favourites`, code, input);
  }
  startGalleryZip(token: string, setId?: string, code?: string) {
    return this.pub<{ jobId: string }>('POST', `/g/${encodeURIComponent(token)}/zip`, code, setId ? { setId } : {});
  }
  galleryZip(token: string, jobId: string, code?: string) {
    return this.pub<{ ready: boolean; url?: string }>('GET', `/g/${encodeURIComponent(token)}/zip/${encodeURIComponent(jobId)}`, code);
  }

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await this.getToken();
    return this.send<T>(method, path, body, token ? { Authorization: `Bearer ${token}` } : {});
  }

  /** Share-link calls: no sign-in, but the gallery's access code when it has one. */
  private pub<T>(method: string, path: string, code?: string, body?: unknown): Promise<T> {
    return this.send<T>(method, path, body, code ? { 'x-gallery-code': code } : {});
  }

  private async send<T>(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<T> {
    const res = await fetch(this.baseUrl.replace(/\/$/, '') + path, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; needsCode?: boolean };
    if (!res.ok) throw new ApiError(res.status, json.error ?? res.statusText, !!json.needsCode);
    return json as T;
  }
}
