import { describe, expect, it } from 'vitest';
import { computeFee } from './fees';

describe('computeFee', () => {
  it('charges 12% on standard and 9% on premium', () => {
    expect(computeFee(150_000, 'standard')).toEqual({ rate: 0.12, feePence: 18_000, payoutPence: 132_000 });
    expect(computeFee(150_000, 'premium')).toEqual({ rate: 0.09, feePence: 13_500, payoutPence: 136_500 });
  });

  it('waives the fee on the first three bookings', () => {
    expect(computeFee(150_000, 'standard', 2).feePence).toBe(0);
    expect(computeFee(150_000, 'standard', 3).feePence).toBe(18_000);
  });
});
