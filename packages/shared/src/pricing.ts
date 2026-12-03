import type { CrewRole, Occasion } from './domain';

/**
 * Client-facing offers. Applied automatically by the API when a booking is created, and
 * shown on the home page rate cards, so what is advertised is what is charged.
 */
export interface OfferSettings {
  firstBooking: { enabled: boolean; rate: number; capPence: number };
  crew: { enabled: boolean; rate: number; minCrew: number };
}

/** Defaults; the live values are edited by admins in site content (see content.ts). */
export const DEFAULT_OFFERS: OfferSettings = {
  firstBooking: { enabled: true, rate: 0.15, capPence: 7500 },
  crew: { enabled: true, rate: 0.1, minCrew: 3 },
};

/** Codes and labels follow the configured percentages, so copy never drifts from pricing. */
export function describeOffers(o: OfferSettings = DEFAULT_OFFERS) {
  const fb = Math.round(o.firstBooking.rate * 100);
  const cr = Math.round(o.crew.rate * 100);
  return {
    firstBooking: { ...o.firstBooking, code: `FIRST${fb}`, label: `${fb}% off your first booking` },
    crew: { ...o.crew, code: `CREW${cr}`, label: `${cr}% off crews of ${o.crew.minCrew} or more` },
  };
}

export const OFFERS = describeOffers(DEFAULT_OFFERS);

export interface Discount {
  code: string;
  label: string;
  amountPence: number;
}

export interface Quote {
  subtotalPence: number;
  discounts: Discount[];
  totalPence: number;
}

export function computeQuote(input: { hourlyRatesPence: number[]; hours: number; isFirstBooking: boolean; offers?: OfferSettings }): Quote {
  const offers = describeOffers(input.offers ?? DEFAULT_OFFERS);
  const subtotalPence = input.hourlyRatesPence.reduce((s, r) => s + r * input.hours, 0);
  const discounts: Discount[] = [];
  if (offers.crew.enabled && input.hourlyRatesPence.length >= offers.crew.minCrew) {
    discounts.push({ code: offers.crew.code, label: offers.crew.label, amountPence: Math.round(subtotalPence * offers.crew.rate) });
  }
  if (offers.firstBooking.enabled && input.isFirstBooking) {
    const afterCrew = subtotalPence - discounts.reduce((s, d) => s + d.amountPence, 0);
    const amountPence = Math.min(Math.round(afterCrew * offers.firstBooking.rate), offers.firstBooking.capPence);
    discounts.push({ code: offers.firstBooking.code, label: offers.firstBooking.label, amountPence });
  }
  return { subtotalPence, discounts, totalPence: subtotalPence - discounts.reduce((s, d) => s + d.amountPence, 0) };
}

/** Rate cards on the home page: the occasion, who you get, and how many hours are included. */
export interface RateCard {
  occasion: Occasion;
  name: string;
  role: CrewRole;
  hours: number;
  includes: string[];
  image: string;
}

export const RATE_CARDS: RateCard[] = [
  { occasion: 'birthday', name: 'Birthday and party', role: 'photographer', hours: 2, includes: ['2 hours of coverage', 'Candids and group shots', 'Instant confirm available'], image: 'birthday' },
  { occasion: 'portraits', name: 'Portraits and headshots', role: 'photographer', hours: 1, includes: ['1 hour session', 'On location or at home', 'Families welcome'], image: 'portraits' },
  { occasion: 'wedding', name: 'Wedding essentials', role: 'photographer', hours: 6, includes: ['6 hours of coverage', 'Ceremony to first dance', 'Add a videographer anytime'], image: 'wedding' },
  { occasion: 'pageant', name: 'Beauty pageant', role: 'photographer', hours: 4, includes: ['4 hours of coverage', 'Catwalk rounds and the crowning', 'Add a videographer for the stage'], image: 'pageant' },
  { occasion: 'corporate', name: 'Corporate event', role: 'photographer', hours: 3, includes: ['3 hours of coverage', 'Speakers, stage and networking', 'Shot list agreed in chat'], image: 'corporate' },
  { occasion: 'real-estate', name: 'Property listing', role: 'drone', hours: 1, includes: ['1 hour on site', 'Interiors plus aerial exterior', 'Listing-ready framing'], image: 'real-estate' },
  { occasion: 'food', name: 'Restaurant and menu', role: 'photographer', hours: 2, includes: ['2 hours on site', 'Dishes, drinks and the room', 'Shot list agreed in chat'], image: 'food' },
];

/** The cheapest hourly rate among creators offering `role`, or null when none do. */
export function cheapestRate(creators: { roles: CrewRole[]; hourlyRatePence: number }[], role: CrewRole): number | null {
  const rates = creators.filter((c) => c.roles.includes(role)).map((c) => c.hourlyRatePence);
  return rates.length ? Math.min(...rates) : null;
}
