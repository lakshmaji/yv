/**
 * Whether a board carries code that simulating it would run: a condition or a
 * script, anywhere in it, stored versions included.
 */
export const runsCode = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  Object.entries(value).some(
    ([key, v]) => ((key === 'when' || key === 'script') && typeof v === 'string' && v !== '') || runsCode(v),
  );
