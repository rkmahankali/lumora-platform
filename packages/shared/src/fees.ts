import type { FeePlan } from './domain';

export const FEE_RATES: Record<FeePlan, number> = { standard: 0.12, premium: 0.09 };
/** Creators pay no fee on their first few completed bookings. */
export const FREE_BOOKINGS = 3;

export interface FeeBreakdown {
  rate: number;
  feePence: number;
  payoutPence: number;
}

export function computeFee(valuePence: number, plan: FeePlan, completedBookings = Infinity): FeeBreakdown {
  const rate = completedBookings < FREE_BOOKINGS ? 0 : FEE_RATES[plan];
  const feePence = Math.round(valuePence * rate);
  return { rate, feePence, payoutPence: valuePence - feePence };
}

export function formatPence(pence: number, currency = 'GBP'): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    maximumFractionDigits: pence % 100 === 0 ? 0 : 2,
  }).format(pence / 100);
}
