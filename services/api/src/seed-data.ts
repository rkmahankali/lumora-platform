import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import type { Creator, CrewRole } from '@lumora/shared';

interface PrototypeCreator {
  id: number;
  name: string;
  type: 'Photographer' | 'Videographer' | 'Both';
  city: string;
  loc: string;
  specs: string[];
  rating: number;
  reviews: number;
  price: number;
  verified: boolean;
  insurance: boolean;
  instantConfirm: boolean;
  bookings: number;
  c1: string;
  c2: string;
  languages: string[];
  equipment: string[];
  bio: string;
}

/**
 * The prototype's demo rates (£160–£450/hr) sit above the UK market (roughly £125–£175/hr
 * for events). Demo creators are repriced to undercut it; real creators set their own rate.
 */
const DEMO_PRICE_FACTOR = 0.45;
const demoRatePence = (pounds: number) => Math.round((pounds * DEMO_PRICE_FACTOR) / 5) * 5 * 100;

const PROTOTYPE_SEED = fileURLToPath(new URL('../../../js/seed-data.js', import.meta.url));

/** Converts the prototype's demo creators (js/seed-data.js) into API creator records. */
export function loadSeedCreators(path = PROTOTYPE_SEED): Creator[] {
  const sandbox = { window: {} as { KLUMORA_CREATORS?: PrototypeCreator[] } };
  vm.runInNewContext(readFileSync(path, 'utf8'), sandbox);
  return (sandbox.window.KLUMORA_CREATORS ?? []).map((p) => {
    const roles: CrewRole[] = [];
    if (p.type !== 'Videographer') roles.push('photographer');
    if (p.type !== 'Photographer') roles.push('videographer');
    if (p.specs.some((s) => /drone|aerial/i.test(s))) roles.push('drone');
    return {
      id: `seed-${p.id}`,
      name: p.name,
      roles,
      city: p.city,
      area: p.loc,
      specialties: p.specs,
      bio: p.bio,
      hourlyRatePence: demoRatePence(p.price),
      ratingSum: Math.round(p.rating * p.reviews),
      ratingCount: p.reviews,
      completedBookings: p.bookings,
      verified: p.verified,
      insured: p.insurance,
      instantConfirm: p.instantConfirm,
      languages: p.languages,
      equipment: p.equipment,
      plan: 'standard',
      accent: [p.c1, p.c2],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
  });
}
