import { describe, expect, it } from 'vitest';
import { revealedAfterRemoving } from './reveal';

describe('revealedAfterRemoving', () => {
  const cases: { name: string; revealed: string[]; remove: number; want: string[] }[] = [
    { name: 'forgets the removed row', revealed: ['e:0'], remove: 0, want: [] },
    { name: 'moves later flags up with their rows', revealed: ['e:1', 'e:3'], remove: 0, want: ['e:0', 'e:2'] },
    { name: 'leaves earlier rows alone', revealed: ['e:0'], remove: 2, want: ['e:0'] },
    { name: 'leaves other environments alone', revealed: ['other:1', 'e:1'], remove: 0, want: ['other:1', 'e:0'] },
    { name: 'reads an id that contains a colon', revealed: ['a:b:2'], remove: 0, want: ['a:b:2'] },
  ];
  it.each(cases)('$name', ({ revealed, remove, want }) => {
    expect([...revealedAfterRemoving(new Set(revealed), 'e', remove)]).toEqual(want);
  });
});
