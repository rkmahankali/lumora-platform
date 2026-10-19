import type { CrewRole, Occasion } from './domain';

/**
 * Client-facing offers. Applied automatically by the API when a booking is created, and
 * shown on the home page rate cards, so what is advertised is what is charged.
 */
export const OFFERS = {
  firstBooking: { code: 'FIRST15', label: '15% off your first booking', rate: 0.15, capPence: 7500 },
  crew: { code: 'CREW10', label: '10% off crews of 3 or more', rate: 0.1, minCrew: 3 },
} as const;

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

export function computeQuote(input: { hourlyRatesPence: number[]; hours: number; isFirstBooking: boolean }): Quote {
  const subtotalPence = input.hourlyRatesPence.reduce((s, r) => s + r * input.hours, 0);
  const discounts: Discount[] = [];
  if (input.hourlyRatesPence.length >= OFFERS.crew.minCrew) {
    discounts.push({ code: OFFERS.crew.code, label: OFFERS.crew.label, amountPence: Math.round(subtotalPence * OFFERS.crew.rate) });
  }
  if (input.isFirstBooking) {
    const afterCrew = subtotalPence - discounts.reduce((s, d) => s + d.amountPence, 0);
    const amountPence = Math.min(Math.round(afterCrew * OFFERS.firstBooking.rate), OFFERS.firstBooking.capPence);
    discounts.push({ code: OFFERS.firstBooking.code, label: OFFERS.firstBooking.label, amountPence });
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
  { occasion: 'corporate', name: 'Corporate event', role: 'photographer', hours: 3, includes: ['3 hours of coverage', 'Speakers, stage and networking', 'Shot list agreed in chat'], image: 'corporate' },
  { occasion: 'real-estate', name: 'Property listing', role: 'drone', hours: 1, includes: ['1 hour on site', 'Interiors plus aerial exterior', 'Listing-ready framing'], image: 'real-estate' },
  { occasion: 'food', name: 'Restaurant and menu', role: 'photographer', hours: 2, includes: ['2 hours on site', 'Dishes, drinks and the room', 'Shot list agreed in chat'], image: 'food' },
];

/** The cheapest hourly rate among creators offering `role`, or null when none do. */
export function cheapestRate(creators: { roles: CrewRole[]; hourlyRatePence: number }[], role: CrewRole): number | null {
  const rates = creators.filter((c) => c.roles.includes(role)).map((c) => c.hourlyRatePence);
  return rates.length ? Math.min(...rates) : null;
}
