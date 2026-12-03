import { z } from 'zod';
import type { Discount } from './pricing';

export const OCCASIONS = {
  wedding: 'Wedding',
  birthday: 'Birthday & party',
  portraits: 'Portraits & headshots',
  corporate: 'Corporate event',
  pageant: 'Beauty pageant',
  product: 'Product & e-commerce',
  'real-estate': 'Real estate',
  food: 'Restaurant & food',
  sports: 'Sports',
  'music-video': 'Music video',
  drone: 'Drone & aerial',
} as const;
export type Occasion = keyof typeof OCCASIONS;
export const occasionSchema = z.enum(Object.keys(OCCASIONS) as [Occasion, ...Occasion[]]);

export const CREW_ROLES = {
  photographer: 'Photographer',
  videographer: 'Videographer',
  drone: 'Drone',
  editor: 'Editor',
} as const;
export type CrewRole = keyof typeof CREW_ROLES;
export const crewRoleSchema = z.enum(Object.keys(CREW_ROLES) as [CrewRole, ...CrewRole[]]);

export const MAX_CREW = 5;

export interface Creator {
  id: string;
  /** Cognito user id of the account that manages this profile; absent for seeded demo profiles. */
  ownerId?: string;
  name: string;
  roles: CrewRole[];
  city: string;
  area: string;
  specialties: string[];
  bio: string;
  hourlyRatePence: number;
  ratingSum: number;
  ratingCount: number;
  completedBookings: number;
  verified: boolean;
  insured: boolean;
  instantConfirm: boolean;
  languages: string[];
  equipment: string[];
  plan: FeePlan;
  accent: [string, string];
  createdAt: string;
  portfolioUrl?: string;
  instagram?: string;
  /** Code this creator shares to refer others. */
  referralCode?: string;
  /** Creator id of whoever referred this creator. */
  referredBy?: string;
  verification?: Verification;
}

export type VerificationStatus = 'not_started' | 'pending' | 'verified' | 'rejected';

/** Light-touch vetting: an ID check for everyone, plus a basic DBS check when the creator opts in. */
export interface Verification {
  status: VerificationStatus;
  legalName?: string;
  dbsRequested: boolean;
  submittedAt?: string;
  reviewedAt?: string;
  /** Reviewer's note, e.g. why a submission was rejected. */
  reviewNote?: string;
}

/** What a reviewer sees for each creator waiting on verification. */
export interface PendingVerification {
  creatorId: string;
  name: string;
  city: string;
  roles: CrewRole[];
  legalName?: string;
  dbsRequested: boolean;
  submittedAt?: string;
  portfolioUrl?: string;
  instagram?: string;
}

export type VerificationDecision = 'approve' | 'reject';

/** Applies a reviewer's decision: approval adds the Verified badge, rejection removes it. */
export function decideVerification(creator: Creator, decision: VerificationDecision, at: string, note?: string): Creator {
  const approved = decision === 'approve';
  return {
    ...creator,
    verified: approved,
    verification: {
      dbsRequested: false,
      ...creator.verification,
      status: approved ? 'verified' : 'rejected',
      reviewedAt: at,
      ...(note ? { reviewNote: note } : {}),
    },
  };
}

export function creatorRating(c: Pick<Creator, 'ratingSum' | 'ratingCount'>): number | null {
  return c.ratingCount ? Math.round((c.ratingSum / c.ratingCount) * 10) / 10 : null;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  /** Set when this user manages a creator profile. */
  creatorId?: string;
  ratingSum: number;
  ratingCount: number;
  createdAt: string;
}

export type FeePlan = 'standard' | 'premium';

export const BOOKING_STATUSES = [
  'requested',
  'booked',
  'en_route',
  'shooting',
  'editing',
  'delivered',
  'declined',
  'cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const STATUS_LABELS: Record<BookingStatus, string> = {
  requested: 'Requested',
  booked: 'Booked',
  en_route: 'En route',
  shooting: 'Shooting',
  editing: 'Editing',
  delivered: 'Delivered',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

/** The happy path shown as a progress timeline in both apps. */
export const STATUS_TIMELINE: BookingStatus[] = ['booked', 'en_route', 'shooting', 'editing', 'delivered'];

export type CrewResponse = 'pending' | 'accepted' | 'declined';

export interface CrewMember {
  creatorId: string;
  name: string;
  role: CrewRole;
  hourlyRatePence: number;
  response: CrewResponse;
}

export interface Booking {
  id: string;
  clientId: string;
  clientName: string;
  occasion: Occasion;
  date: string;
  startTime: string;
  hours: number;
  address: string;
  notes: string;
  crew: CrewMember[];
  status: BookingStatus;
  /** Sum of crew hourly rates × hours, before offers. */
  subtotalPence?: number;
  discounts?: Discount[];
  /** What the client pays, after offers. */
  totalPence: number;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface Message {
  bookingId: string;
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface LocationPing {
  bookingId: string;
  creatorId: string;
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface Rating {
  bookingId: string;
  raterId: string;
  /** creator id when a client rates a creator, client user id when a creator rates the client */
  targetId: string;
  targetKind: 'creator' | 'client';
  score: number;
  comment: string;
  createdAt: string;
}

// ── Request schemas (validated by the API, reused by the apps' forms) ─────────

export const createBookingSchema = z.object({
  occasion: occasionSchema,
  date: z.iso.date(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'),
  hours: z.number().int().min(1).max(12),
  address: z.string().trim().min(3).max(200),
  notes: z.string().trim().max(2000).default(''),
  crew: z
    .array(z.object({ creatorId: z.string().min(1), role: crewRoleSchema }))
    .min(1)
    .max(MAX_CREW)
    .refine((c) => new Set(c.map((m) => m.creatorId)).size === c.length, 'Each creator can only be added once'),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;

export const crewResponseSchema = z.object({ response: z.enum(['accepted', 'declined']) });
export const statusUpdateSchema = z.object({ status: z.enum(BOOKING_STATUSES) });
export const messageSchema = z.object({ body: z.string().trim().min(1).max(2000) });
export const locationSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export const ratingSchema = z.object({
  targetId: z.string().min(1),
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
});
export const updateProfileSchema = z.object({ name: z.string().trim().min(1).max(80) });
export const creatorProfileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  roles: z.array(crewRoleSchema).min(1),
  city: z.string().trim().min(1).max(60),
  area: z.string().trim().max(80).default(''),
  specialties: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  bio: z.string().trim().max(1000).default(''),
  hourlyRatePence: z.number().int().min(1000).max(1_000_000),
  languages: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  equipment: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  plan: z.enum(['standard', 'premium']).default('standard'),
  /** Accept requests automatically; creators turn this on when they are free to take work. */
  instantConfirm: z.boolean().optional(),
  portfolioUrl: z.union([z.url({ protocol: /^https?$/ }), z.literal('')]).optional(),
  instagram: z.string().trim().regex(/^@?[\w.]{1,30}$/, 'Use your Instagram handle').or(z.literal('')).optional(),
  /** A referral code from another creator; only applied when the profile is first created. */
  referralCode: z.string().trim().max(20).optional(),
});
export type CreatorProfileInput = z.input<typeof creatorProfileSchema>;

export const verificationSchema = z.object({
  legalName: z.string().trim().min(2).max(120),
  dbs: z.boolean().default(false),
  consent: z.literal(true, 'Please agree to the checks to continue'),
});
export type VerificationInput = z.input<typeof verificationSchema>;

export const verificationDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(500).optional(),
});
