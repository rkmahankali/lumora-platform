import { z } from 'zod';
import { crewRoleSchema, occasionSchema } from './domain';
import { DEFAULT_OFFERS, RATE_CARDS } from './pricing';

/**
 * Editable site and app content. Admins publish it from /admin/content; the web and mobile
 * apps read GET /content and refresh it while open, so changes appear without a deploy.
 * Images are paths under the web app's public folder or uploaded media URLs.
 */

const text = (max: number) => z.string().trim().max(max);
const image = z.string().trim().max(500).regex(/^(\/|https:\/\/)/, 'Use a site path (/images/…) or an https URL');

export const siteContentSchema = z.object({
  announcement: z.object({
    enabled: z.boolean(),
    text: text(140),
    linkLabel: text(40),
    href: text(200),
  }),
  hero: z.object({
    eyebrow: text(60),
    headline: text(90).min(3),
    subhead: text(240),
    ctaLabel: text(40).min(2),
    image,
  }),
  offers: z.object({
    firstBooking: z.object({ enabled: z.boolean(), rate: z.number().min(0).max(0.5), capPence: z.number().int().min(0).max(100_000) }),
    crew: z.object({ enabled: z.boolean(), rate: z.number().min(0).max(0.5), minCrew: z.number().int().min(2).max(5) }),
  }),
  explore: z
    .array(
      z.object({
        enabled: z.boolean(),
        occasion: occasionSchema,
        role: crewRoleSchema,
        title: text(60).min(2),
        blurb: text(160),
        image,
      }),
    )
    .max(16),
  rateCards: z
    .array(
      z.object({
        enabled: z.boolean(),
        occasion: occasionSchema,
        name: text(60).min(2),
        role: crewRoleSchema,
        hours: z.number().int().min(1).max(12),
        includes: z.array(text(60)).max(5),
        image,
      }),
    )
    .max(12),
  creators: z.object({
    headline: text(90).min(3),
    subhead: text(240),
    ctaLabel: text(40).min(2),
    image,
  }),
  app: z.object({
    promoTitle: text(60),
    promoBody: text(140),
  }),
});

export type SiteContent = z.infer<typeof siteContentSchema>;

export interface ContentRecord {
  content: SiteContent;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

const OCCASION_IMAGE = (o: string) => `/images/occasions/${o}.svg`;

export const DEFAULT_CONTENT: SiteContent = {
  announcement: { enabled: true, text: 'New here? Your first shoot is 15% off, applied automatically.', linkLabel: 'Find a creator', href: '/creators/' },
  hero: {
    eyebrow: 'Photographers · Videographers · Drone',
    headline: 'Every moment deserves its light.',
    subhead: 'Real creators near you, real prices upfront. Book one or a crew of five in a minute, then watch them arrive.',
    ctaLabel: 'See who’s free',
    image: '/images/occasions/wedding.svg',
  },
  offers: DEFAULT_OFFERS,
  explore: [
    { occasion: 'wedding', role: 'photographer', title: 'Weddings', blurb: 'Ceremony, portraits and the first dance, by one creator or a full crew.' },
    { occasion: 'birthday', role: 'photographer', title: 'Birthdays & parties', blurb: 'Candids your guests will actually share.' },
    { occasion: 'portraits', role: 'photographer', title: 'Portraits & families', blurb: 'Headshots, couples and families, at home or outdoors.' },
    { occasion: 'real-estate', role: 'drone', title: 'Property', blurb: 'Interiors and aerial exteriors that get listings noticed.' },
    { occasion: 'corporate', role: 'photographer', title: 'Corporate events', blurb: 'Conferences, launches and team days, start to finish.' },
    { occasion: 'food', role: 'photographer', title: 'Food & restaurants', blurb: 'Menus and signature dishes that make people hungry.' },
    { occasion: 'product', role: 'photographer', title: 'Products', blurb: 'Packshots and lifestyle sets for your shop and socials.' },
    { occasion: 'music-video', role: 'videographer', title: 'Music & performance', blurb: 'Gigs, promos and behind-the-scenes reels.' },
  ].map((e) => ({ ...e, enabled: true, image: OCCASION_IMAGE(e.occasion) })) as SiteContent['explore'],
  rateCards: RATE_CARDS.map((c) => ({ enabled: true, occasion: c.occasion, name: c.name, role: c.role, hours: c.hours, includes: [...c.includes], image: OCCASION_IMAGE(c.image) })),
  creators: {
    headline: 'Get booked. Get better. Get seen.',
    subhead: 'One membership for photographers, videographers and drone pilots: paid work near you, the tools to deliver it and the exposure to grow.',
    ctaLabel: 'Join in 5 minutes',
    image: '/images/creators/hero.svg',
  },
  app: { promoTitle: 'Book a whole crew', promoBody: 'Photo, video and drone on one booking, with one chat.' },
};

export function defaultContentRecord(): ContentRecord {
  return { content: DEFAULT_CONTENT, version: 0, updatedAt: '1970-01-01T00:00:00.000Z', updatedBy: 'default' };
}

/** Image types admins may upload. SVG is excluded because it can carry scripts. */
export const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024;
export const mediaUploadSchema = z.object({
  filename: text(120).min(1),
  contentType: z.enum(MEDIA_TYPES),
});
