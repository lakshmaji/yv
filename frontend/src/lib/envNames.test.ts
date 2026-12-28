import { describe, expect, it } from 'vitest';
import { newEnvName } from './envNames';

describe('naming a new environment', () => {
  const cases: { name: string; has: string[]; want: string }[] = [
    { name: 'starts at one', has: [], want: 'env-1' },
    { name: 'counts on from what there is', has: ['prod', 'staging'], want: 'env-3' },
    // Deleting env-1 of two left the count pointing at env-2 again, and the
    // save refused the duplicate.
    { name: 'skips a name still in use', has: ['env-2'], want: 'env-3' },
    { name: 'skips it in any case', has: ['ENV-2 '], want: 'env-3' },
  ];
  it.each(cases)('$name', ({ has, want }) => {
    expect(newEnvName(has.map((name) => ({ name })))).toBe(want);
  });
});
