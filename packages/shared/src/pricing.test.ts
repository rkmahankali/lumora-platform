import { describe, expect, it } from 'vitest';
import { computeQuote } from './pricing';

describe('computeQuote', () => {
  it('charges the plain subtotal with no offers', () => {
    expect(computeQuote({ hourlyRatesPence: [10_000], hours: 2, isFirstBooking: false })).toEqual({
      subtotalPence: 20_000,
      discounts: [],
      totalPence: 20_000,
    });
  });

  it('takes 15% off a first booking, capped at £75', () => {
    expect(computeQuote({ hourlyRatesPence: [10_000], hours: 2, isFirstBooking: true }).totalPence).toBe(17_000);
    expect(computeQuote({ hourlyRatesPence: [20_000], hours: 6, isFirstBooking: true }).totalPence).toBe(112_500);
  });

  it('stacks the crew deal before the first-booking offer', () => {
    const q = computeQuote({ hourlyRatesPence: [10_000, 10_000, 10_000], hours: 2, isFirstBooking: true });
    expect(q.discounts.map((d) => [d.code, d.amountPence])).toEqual([
      ['CREW10', 6_000],
      ['FIRST15', 7_500],
    ]);
    expect(q.totalPence).toBe(46_500);
  });
});
