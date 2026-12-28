import { describe, expect, it } from 'vitest';
import { createOpenEcho } from './openEcho';

describe('createOpenEcho', () => {
  const cases: { name: string; detail: number; after: number; at: [number, number]; want: boolean }[] = [
    { name: 'the second click of a double-click', detail: 1, after: 180, at: [100, 100], want: true },
    { name: 'a shaky second click', detail: 1, after: 180, at: [104, 103], want: true },
    { name: 'a quick click somewhere else', detail: 1, after: 180, at: [140, 100], want: false },
    { name: 'a later click in the same place', detail: 1, after: 500, at: [100, 100], want: false },
    { name: 'after opening from the keyboard', detail: 0, after: 0, at: [100, 100], want: false },
  ];
  it.each(cases)('$name', ({ detail, after, at: [clientX, clientY], want }) => {
    let t = 1000;
    const echo = createOpenEcho(() => t);
    echo.opened({ detail, clientX: 100, clientY: 100 });
    t += after;
    expect(echo.swallows({ clientX, clientY })).toBe(want);
  });

  it('swallows nothing before anything has opened', () => {
    expect(createOpenEcho(() => 0).swallows({ clientX: 0, clientY: 0 })).toBe(false);
  });
});
