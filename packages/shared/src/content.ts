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
/** Stand-in photos (free Unsplash licence, see apps/web/public/images/photos/CREDITS.md) until real shoots replace them. */
const PHOTO = (name: string) => `/images/photos/${name}.jpg`;

/** Extra photos a section cycles through after its main image (up to five in all). */
const moreImages = z.array(image).max(4).default([]);

/** The drone camera moves Lumora previews, so clients can pick the shot before they book. */
export const DRONE_SHOTS = [
  { id: 'orbit', name: 'Orbit', blurb: 'Circles your venue at a steady height, keeping it centre frame.', altitude: '45 m', gimbal: '−35°', speed: '6 m/s' },
  { id: 'dronie', name: 'Dronie', blurb: 'Starts on your faces, then pulls up and back to reveal the whole place.', altitude: '12 → 60 m', gimbal: '−20°', speed: '4 m/s' },
  { id: 'topdown', name: 'Top-down', blurb: 'Looks straight down: patterns, crowds, tables and rooftops.', altitude: '80 m', gimbal: '−90°', speed: '2 m/s' },
  { id: 'reveal', name: 'Reveal', blurb: 'Rises over a hedge or roofline to unveil the view behind it.', altitude: '8 → 40 m', gimbal: '−10°', speed: '3 m/s' },
  { id: 'flyover', name: 'Fly-over', blurb: 'Glides low and steady along a drive, river or coastline.', altitude: '25 m', gimbal: '−45°', speed: '9 m/s' },
] as const;
export type DroneShot = (typeof DRONE_SHOTS)[number];

const DEFAULT_DRONE = {
  enabled: true,
  eyebrow: 'Dronography',
  headline: 'Your day, seen from the sky.',
  subhead: 'Book a drone pilot on their own or add one to your crew. Preview the camera move you want before you book.',
  ctaLabel: 'Book a drone pilot',
  image: PHOTO('drone-1'),
  images: ['drone-2', 'drone-3', 'drone-4', 'drone-5'].map(PHOTO),
};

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
    images: moreImages,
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
        images: moreImages,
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
  drone: z
    .object({
      enabled: z.boolean(),
      eyebrow: text(60),
      headline: text(90).min(3),
      subhead: text(240),
      ctaLabel: text(40).min(2),
      image,
      images: moreImages,
    })
    .default(DEFAULT_DRONE),
  creators: z.object({
    headline: text(90).min(3),
    subhead: text(240),
    ctaLabel: text(40).min(2),
    image,
    images: moreImages,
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

const PHOTO_SETS: Partial<Record<string, string[]>> = {
  wedding: ['wedding-1', 'wedding-2', 'wedding-3'],
  birthday: ['birthday-1', 'birthday-2', 'birthday-3'],
  portraits: ['portraits-1', 'portraits-2', 'portraits-3'],
  corporate: ['corporate-1', 'corporate-2', 'corporate-3'],
  'real-estate': ['realestate-1', 'realestate-2', 'realestate-3'],
  food: ['food-1', 'food-2', 'food-3'],
  drone: ['drone-1', 'drone-4', 'drone-5'],
  product: ['product-1', 'product-2', 'product-3'],
  'music-video': ['music-1', 'music-2', 'music-3'],
  pageant: ['pageant-1', 'pageant-2', 'pageant-3'],
};
const OCCASION_IMAGE = (o: string) => (PHOTO_SETS[o] ? PHOTO(PHOTO_SETS[o]![0]!) : `/images/occasions/${o}.svg`);
const OCCASION_MORE = (o: string) => (PHOTO_SETS[o] ?? []).slice(1).map(PHOTO);

/** Every photo a section shows: its main image first, then the extras, without repeats. */
export function gallery(section: { image: string; images?: string[] }): string[] {
  return [...new Set([section.image, ...(section.images ?? [])].filter(Boolean))].slice(0, 5);
}

export const DEFAULT_CONTENT: SiteContent = {
  announcement: { enabled: true, text: 'New here? Your first shoot is 15% off, applied automatically.', linkLabel: 'Find a creator', href: '/creators/' },
  hero: {
    eyebrow: 'Photographers · Videographers · Drone',
    headline: 'Every moment deserves its light.',
    subhead: 'Real creators near you, real prices upfront. Book one or a crew of five in a minute, then watch them arrive.',
    ctaLabel: 'See who’s free',
    image: PHOTO('hero-1'),
    images: ['hero-2', 'hero-3', 'hero-4', 'hero-5'].map(PHOTO),
  },
  offers: DEFAULT_OFFERS,
  explore: [
    { occasion: 'wedding', role: 'photographer', title: 'Weddings', blurb: 'Ceremony, portraits and the first dance, by one creator or a full crew.' },
    { occasion: 'pageant', role: 'photographer', title: 'Beauty pageants', blurb: 'Catwalk rounds, the crowning moment and contestant portfolios, from local titles to national finals.' },
    { occasion: 'birthday', role: 'photographer', title: 'Birthdays & parties', blurb: 'Candids your guests will actually share.' },
    { occasion: 'portraits', role: 'photographer', title: 'Portraits & families', blurb: 'Headshots, couples and families, at home or outdoors.' },
    { occasion: 'drone', role: 'drone', title: 'Drone & aerial', blurb: 'Venues, estates and coastlines from above, flown by a pilot.' },
    { occasion: 'real-estate', role: 'drone', title: 'Property', blurb: 'Interiors and aerial exteriors that get listings noticed.' },
    { occasion: 'corporate', role: 'photographer', title: 'Corporate events', blurb: 'Conferences, launches and team days, start to finish.' },
    { occasion: 'food', role: 'photographer', title: 'Food & restaurants', blurb: 'Menus and signature dishes that make people hungry.' },
    { occasion: 'product', role: 'photographer', title: 'Products', blurb: 'Packshots and lifestyle sets for your shop and socials.' },
    { occasion: 'music-video', role: 'videographer', title: 'Music & performance', blurb: 'Gigs, promos and behind-the-scenes reels.' },
  ].map((e) => ({ ...e, enabled: true, image: OCCASION_IMAGE(e.occasion), images: OCCASION_MORE(e.occasion) })) as SiteContent['explore'],
  rateCards: RATE_CARDS.map((c) => ({ enabled: true, occasion: c.occasion, name: c.name, role: c.role, hours: c.hours, includes: [...c.includes], image: OCCASION_IMAGE(c.image) })),
  drone: DEFAULT_DRONE,
  creators: {
    headline: 'Get booked. Get better. Get seen.',
    subhead: 'One membership for photographers, videographers and drone pilots: paid work near you, the tools to deliver it and the exposure to grow.',
    ctaLabel: 'Join in 5 minutes',
    image: PHOTO('creator-1'),
    images: ['creator-2', 'creator-3', 'creator-4'].map(PHOTO),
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
