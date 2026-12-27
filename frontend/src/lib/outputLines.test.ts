import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CmdState } from '../types';
import { GATHER_MAX, GATHER_MS, MAX_LINES, appendLines, gatherLines } from './outputLines';

const state = (lines: string[]): CmdState =>
  ({ lines, collapsed: false, exitCode: null, stopped: false, running: true, trimmedCount: 0 });
const numbered = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `${i + from}`);

describe('appending output', () => {
  const cases: { name: string; kept: number; fresh: number; length: number; first: string; trimmed: number }[] = [
    { name: 'keeps everything under the cap', kept: 10, fresh: 5, length: 15, first: '0', trimmed: 0 },
    { name: 'lets it run past the cap for a while', kept: MAX_LINES, fresh: 500, length: MAX_LINES + 500, first: '0', trimmed: 0 },
    { name: 'then trims back to it, counting what went', kept: MAX_LINES, fresh: 501, length: MAX_LINES, first: '501', trimmed: 501 },
    { name: 'even when one batch is larger than the cap', kept: 0, fresh: MAX_LINES * 2, length: MAX_LINES, first: `${MAX_LINES}`, trimmed: MAX_LINES },
  ];
  it.each(cases)('$name', ({ kept, fresh, length, first, trimmed }) => {
    const out = appendLines(state(numbered(kept)), numbered(fresh, kept));
    expect([out.lines.length, out.lines[0], out.trimmedCount]).toEqual([length, first, trimmed]);
  });
});

describe('gathering output', () => {
  const taken: string[][] = [];
  let gathered = gatherLines((l) => taken.push(l));
  beforeEach(() => {
    vi.useFakeTimers();
    taken.length = 0;
    gathered = gatherLines((l) => taken.push(l));
  });
  afterEach(() => vi.useRealTimers());

  it('hands lines over together, shortly after the first', () => {
    gathered.add('a');
    gathered.add('b');
    expect(taken).toEqual([]);
    vi.advanceTimersByTime(GATHER_MS);
    expect(taken).toEqual([['a', 'b']]);
    vi.advanceTimersByTime(GATHER_MS * 3);
    expect(taken).toHaveLength(1);
  });

  it('does not wait once many are queued', () => {
    for (const line of numbered(GATHER_MAX)) gathered.add(line);
    expect(taken.map((t) => t.length)).toEqual([GATHER_MAX]);
  });

  it('can be shown at once, or forgotten', () => {
    gathered.add('a');
    gathered.flush();
    gathered.add('b');
    gathered.drop();
    vi.advanceTimersByTime(GATHER_MS);
    expect(taken).toEqual([['a']]);
  });
});
