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

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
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

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await this.getToken();
    const res = await fetch(this.baseUrl.replace(/\/$/, '') + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new ApiError(res.status, json.error ?? res.statusText);
    return json as T;
  }
}
