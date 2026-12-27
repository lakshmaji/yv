import { describe, expect, it } from 'vitest';
import { copyName, freeName } from './names';

describe('freeName', () => {
  const cases: { name: string; taken: string[]; want: string }[] = [
    { name: 'a free name is kept', taken: ['Other'], want: 'Shop' },
    { name: 'a taken one is numbered', taken: ['Shop'], want: 'Shop 2' },
    { name: 'past every taken number', taken: ['Shop', 'Shop 2', 'Shop 3'], want: 'Shop 4' },
  ];
  it.each(cases)('$name', ({ taken, want }) => {
    expect(freeName('Shop', new Set(taken))).toBe(want);
  });
});

describe('copyName', () => {
  const long = 'é'.repeat(512);
  const cases: { name: string; of: string; taken: string[]; want: string }[] = [
    { name: 'says it is a copy', of: 'Shop', taken: [], want: 'Shop (copy)' },
    { name: 'numbers a second one', of: 'Shop', taken: ['Shop (copy)'], want: 'Shop (copy) 2' },
    { name: 'cuts a name too long to add to', of: long, taken: [], want: `${'é'.repeat(500)} (copy)` },
    { name: 'between characters, not inside one', of: '😀'.repeat(512), taken: [], want: `${'😀'.repeat(500)} (copy)` },
  ];
  it.each(cases)('$name', ({ of, taken, want }) => {
    expect(copyName(of, new Set(taken))).toBe(want);
  });
});
