import { describe, expect, it } from 'vitest';
import { counted } from './counted';

describe('counted', () => {
  const cases: { n: number; noun: string; want: string }[] = [
    { n: 0, noun: 'run', want: '0 runs' },
    { n: 1, noun: 'run', want: '1 run' },
    { n: 2, noun: 'active day', want: '2 active days' },
  ];
  it.each(cases)('$n $noun', ({ n, noun, want }) => expect(counted(n, noun)).toBe(want));
});
