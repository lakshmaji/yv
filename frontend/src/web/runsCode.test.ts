import { describe, expect, it } from 'vitest';
import { runsCode } from './runsCode';

describe('runsCode', () => {
  it.each<{ name: string; board: unknown; want: boolean }>([
    { name: 'a board with no transforms', board: { id: 'b', elements: [] }, want: false },
    { name: 'a script on the board', board: { transforms: [{ script: 'return packet' }] }, want: true },
    { name: 'a condition on a relation', board: { relations: [{ transforms: [{ when: 'true' }] }] }, want: true },
    {
      name: 'a script in a stored version',
      board: { elements: [{ versions: [{ elements: [{ transforms: [{ script: 'x' }] }] }] }] },
      want: true,
    },
    { name: 'empty code is none', board: { transforms: [{ when: '', script: '' }] }, want: false },
    { name: 'a box that is only named script', board: { elements: [{ name: 'script' }] }, want: false },
  ])('$name', ({ board, want }) => {
    expect(runsCode(board)).toBe(want);
  });
});
