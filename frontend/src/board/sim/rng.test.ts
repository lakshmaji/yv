import { describe, expect, it } from 'vitest';
import { seededRng } from './rng';

describe('seededRng', () => {
  const seeds = [0, 1, 42, 2 ** 31, -7];
  it.each(seeds)('seed %s is reproducible and in [0, 1)', (seed) => {
    const a = seededRng(seed);
    const b = seededRng(seed);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it('different seeds give different sequences', () => {
    expect(seededRng(1)()).not.toBe(seededRng(2)());
  });
});
