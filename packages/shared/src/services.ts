import { z } from 'zod';
import type { Occasion } from './domain';
import { occasionSchema } from './domain';

/**
 * Event services from Lumora Partners: everything around the shoot that a customer may need
 * for their event. Customers ask for quotes; Lumora matches them with up to three vetted
 * partners per service and passes the request on.
 */
export const SERVICE_CATEGORIES = {
  'event-management': { name: 'Event management', blurb: 'Planners who run the whole day, from suppliers to schedule.', check: 'Public liability insurance' },
  catering: { name: 'Catering, food & drink', blurb: 'Menus, bar and service staff for any number of guests.', check: 'Food hygiene rating 4 or 5' },
  decor: { name: 'Stage & decoration', blurb: 'Stages, backdrops, flowers, lighting and table styling.', check: 'Public liability insurance' },
  makeup: { name: 'Makeup & hair', blurb: 'Camera-ready looks for brides, contestants, talent and guests.', check: 'Public liability insurance' },
  'music-dj': { name: 'Music & DJ', blurb: 'DJs, bands and sound systems that fill the dance floor.', check: 'PAT-tested kit' },
  anchoring: { name: 'Anchors & hosts', blurb: 'Hosts and MCs who keep the programme moving.', check: 'Public liability insurance' },
  entertainment: { name: 'Entertainment', blurb: 'Dancers, magicians, performers and kids’ entertainers.', check: 'DBS checked for children’s events' },
  venue: { name: 'Venues & halls', blurb: 'Halls, studios and spaces with dates you can book.', check: 'Premises licence checked' },
  transport: { name: 'Transport', blurb: 'Wedding cars, guest coaches and talent transfers.', check: 'Operator licence checked' },
  'staff-security': { name: 'Staff & security', blurb: 'Door staff, stewards, ushers and event crew.', check: 'SIA-licensed staff' },
  cleaning: { name: 'Cleaning', blurb: 'Set-up and after-party clean-ups, and pre-shoot property cleans.', check: 'Public liability insurance' },
} as const;
export type ServiceCategory = keyof typeof SERVICE_CATEGORIES;
export const SERVICE_CATEGORY_IDS = Object.keys(SERVICE_CATEGORIES) as ServiceCategory[];
export const serviceCategorySchema = z.enum(SERVICE_CATEGORY_IDS as [ServiceCategory, ...ServiceCategory[]]);

/** The services most customers add for each occasion, most wanted first. */
export const OCCASION_SERVICES: Record<Occasion, ServiceCategory[]> = {
  wedding: ['makeup', 'decor', 'catering', 'music-dj', 'venue', 'transport'],
  birthday: ['catering', 'decor', 'entertainment', 'music-dj', 'venue'],
  portraits: ['makeup', 'venue'],
  corporate: ['venue', 'catering', 'event-management', 'staff-security', 'anchoring'],
  pageant: ['makeup', 'decor', 'anchoring', 'staff-security', 'venue', 'event-management'],
  product: ['venue', 'makeup'],
  'real-estate': ['cleaning'],
  food: ['cleaning', 'decor'],
  sports: ['staff-security', 'catering', 'transport', 'anchoring'],
  'music-video': ['venue', 'makeup', 'decor', 'transport'],
  drone: [],
};

/** Partners that cover every city. */
export const UK_WIDE = 'UK-wide';

export interface Partner {
  id: string;
  name: string;
  category: ServiceCategory;
  /** Cities served, or UK_WIDE. */
  cities: string[];
  blurb: string;
  /** Logo or photo; a site path or URL. */
  image?: string;
  /** Shown as written, e.g. "From £450". */
  priceFrom?: string;
  website?: string;
  /** Where quote requests go; never shown publicly. */
  email: string;
  phone?: string;
  contactName?: string;
  /** Paid placement: shown first in the directory, always labelled Sponsored. Never affects matching. */
  sponsored: boolean;
  enabled: boolean;
  /** Lumora has checked insurance and the category's licence. */
  verified: boolean;
  /** Admin notes on the checks (licence numbers, dates). Never shown publicly. */
  checksNote?: string;
  /** 0–5 */
  rating?: number;
  /** A demo listing, labelled as such until real partners replace it. */
  sample?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** What visitors see: no contact details or admin notes. */
export type PublicPartner = Omit<Partner, 'email' | 'phone' | 'contactName' | 'checksNote'>;

export const publicPartner = ({ email: _e, phone: _p, contactName: _c, checksNote: _n, ...p }: Partner): PublicPartner => p;

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const partnerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: serviceCategorySchema,
  cities: z.array(z.string().trim().min(2).max(40)).min(1).max(30),
  blurb: z.string().trim().min(10).max(280),
  image: optionalText(500),
  priceFrom: optionalText(40),
  website: z.url().or(z.literal('')).optional(),
  email: z.email(),
  phone: optionalText(30),
  contactName: optionalText(80),
  sponsored: z.boolean().default(false),
  enabled: z.boolean().default(true),
  verified: z.boolean().default(false),
  checksNote: optionalText(500),
  rating: z.number().min(0).max(5).optional(),
  sample: z.boolean().optional(),
});
export type PartnerInput = z.input<typeof partnerSchema>;

export type QuoteStatus = 'new' | 'forwarded' | 'closed';
export const QUOTE_STATUSES: Record<QuoteStatus, string> = { new: 'New', forwarded: 'Sent to partners', closed: 'Closed' };

export interface QuoteMatch {
  category: ServiceCategory;
  partnerIds: string[];
}

export interface QuoteRequest {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  bookingId?: string;
  occasion: Occasion;
  /** YYYY-MM-DD */
  date: string;
  /** City or venue address. */
  place: string;
  categories: ServiceCategory[];
  notes: string;
  /** Up to three partners per service, chosen when the request came in. */
  matches: QuoteMatch[];
  status: QuoteStatus;
  adminNote?: string;
  /** When the customer agreed to share their details with the matched partners. */
  consentAt: string;
  createdAt: string;
  updatedAt: string;
}

export const quoteRequestSchema = z
  .object({
    bookingId: z.string().max(40).optional(),
    occasion: occasionSchema.optional(),
    date: z.iso.date().optional(),
    place: z.string().trim().min(2).max(160).optional(),
    categories: z.array(serviceCategorySchema).min(1).max(SERVICE_CATEGORY_IDS.length),
    notes: z.string().trim().max(1000).default(''),
    phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').or(z.literal('')).optional(),
    consent: z.literal(true, 'Agree to share your details with the matched partners'),
  })
  .refine((v) => v.bookingId || (v.occasion && v.date && v.place), 'Tell us the occasion, date and place');
export type QuoteRequestInput = z.input<typeof quoteRequestSchema>;

export const quoteUpdateSchema = z.object({
  status: z.enum(['new', 'forwarded', 'closed']).optional(),
  adminNote: z.string().trim().max(1000).optional(),
});

/** What the customer agrees to before a request is sent. */
export const QUOTE_CONSENT_TEXT =
  'Share my name, email, phone and event details with up to 3 Lumora partners for each service I picked, so they can send me quotes.';

/** Partners that cover `place`: a city they list appears in it, or they work UK-wide. */
export function servesPlace(p: Pick<Partner, 'cities'>, place: string) {
  const where = place.toLowerCase();
  return p.cities.some((c) => c === UK_WIDE || where.includes(c.toLowerCase()));
}

const byQuality = (a: Partner, b: Partner) => Number(b.verified) - Number(a.verified) || (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name);

/**
 * Up to three partners per service for a request: vetted and best rated first, local partners
 * before UK-wide ones. Paid sponsorship plays no part.
 */
export function matchPartners(partners: Partner[], categories: ServiceCategory[], place: string, perCategory = 3): QuoteMatch[] {
  return categories.map((category) => {
    const able = partners.filter((p) => p.enabled && p.category === category && servesPlace(p, place));
    const local = able.filter((p) => !p.cities.includes(UK_WIDE)).sort(byQuality);
    const wide = able.filter((p) => p.cities.includes(UK_WIDE)).sort(byQuality);
    return { category, partnerIds: [...local, ...wide].slice(0, perCategory).map((p) => p.id) };
  });
}

/** Directory order: at most `maxSponsored` sponsored listings first, then by quality. */
export function directoryOrder<T extends Pick<Partner, 'sponsored' | 'verified' | 'rating' | 'name'>>(partners: T[], maxSponsored = 2): T[] {
  const q = (a: T, b: T) => Number(b.verified) - Number(a.verified) || (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name);
  const sponsored = partners.filter((p) => p.sponsored).sort(q).slice(0, maxSponsored);
  return [...sponsored, ...partners.filter((p) => !sponsored.includes(p)).sort(q)];
}
