import { partnerSchema, type Partner, type PartnerInput } from '@lumora/shared';

/**
 * Fictional partners so the directory and quote flow have something to show before real partners sign up.
 * Every one is marked as a sample listing; their emails go to the reserved example.com domain.
 */
const SAMPLES: (Omit<PartnerInput, 'email'> & { id: string })[] = [
  { id: 'sample-glow', name: 'Glow & Gold Bridal Studio', category: 'makeup', cities: ['London', 'Birmingham'], blurb: 'Bridal, pageant and stage makeup with airbrush and HD finishes. Trials at our Wembley studio.', priceFrom: 'From £180', rating: 4.8, verified: true, sponsored: true },
  { id: 'sample-saffron', name: 'Saffron Table Caterers', category: 'catering', cities: ['London', 'Leicester'], blurb: 'Live counters, plated dinners and canapés for 50 to 800 guests. Halal and vegan menus.', priceFrom: 'From £28 a head', rating: 4.7, verified: true },
  { id: 'sample-mandap', name: 'Mandap & Bloom Decor', category: 'decor', cities: ['London', 'Manchester'], blurb: 'Stages, mandaps, floral walls and pageant runways, designed, built and taken down for you.', priceFrom: 'From £950', rating: 4.9, verified: true },
  { id: 'sample-bassline', name: 'Bassline Events DJs', category: 'music-dj', cities: ['UK-wide'], blurb: 'DJs with sound and lighting rigs for weddings, parties and launches. Bollywood, Afrobeats and house.', priceFrom: 'From £450', rating: 4.6, verified: true },
  { id: 'sample-host', name: 'Hosted by Priya', category: 'anchoring', cities: ['London'], blurb: 'Bilingual host for weddings, galas and pageant finals. Scripts, games and run sheets included.', priceFrom: 'From £350', rating: 4.9, verified: false },
  { id: 'sample-shield', name: 'Shieldline Event Security', category: 'staff-security', cities: ['London', 'Birmingham', 'Manchester'], blurb: 'SIA-licensed door and crowd staff, stewards and backstage security for events of every size.', priceFrom: 'From £22 an hour', rating: 4.5, verified: true },
  { id: 'sample-cars', name: 'Silver Lane Wedding Cars', category: 'transport', cities: ['London', 'Surrey'], blurb: 'Classic and modern chauffeured cars, plus guest coaches between ceremony and reception.', priceFrom: 'From £320', rating: 4.7, verified: true },
  { id: 'sample-hall', name: 'The Regent Hall', category: 'venue', cities: ['Leicester'], blurb: 'Banqueting hall for up to 600 seated, with in-house stage, lighting and parking for 200 cars.', priceFrom: 'From £2,500 a day', rating: 4.4, verified: true, sponsored: true },
  { id: 'sample-planners', name: 'Northstar Event Planning', category: 'event-management', cities: ['UK-wide'], blurb: 'Full planning or on-the-day coordination for weddings, pageants and corporate events.', priceFrom: 'From £1,200', rating: 4.8, verified: true },
  { id: 'sample-sparkle', name: 'Sparkle Clean Events', category: 'cleaning', cities: ['London', 'Birmingham'], blurb: 'Set-up and post-event cleaning crews, waste removal and venue hand-back checks.', priceFrom: 'From £180', rating: 4.5, verified: false },
  { id: 'sample-dhol', name: 'Dhol Thunder Collective', category: 'entertainment', cities: ['UK-wide'], blurb: 'Dhol players, dancers, magicians and LED performers to lift any entrance or after-party.', priceFrom: 'From £300', rating: 4.8, verified: true },
];

export function samplePartners(now = new Date().toISOString()): Partner[] {
  return SAMPLES.map(({ id, ...input }) => ({
    ...partnerSchema.parse({ ...input, email: `${id}@example.com`, enabled: true, sample: true }),
    id,
    createdAt: now,
    updatedAt: now,
  })) as Partner[];
}
