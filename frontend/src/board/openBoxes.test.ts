import { createRoot } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { createOpenBoxes } from './openBoxes';

describe('createOpenBoxes', () => {
  const cases: { name: string; steps: (o: ReturnType<typeof createOpenBoxes>) => void; want: string[] }[] = [
    { name: 'starts empty', steps: () => {}, want: [] },
    { name: 'toggle opens', steps: (o) => o.toggle('a'), want: ['a'] },
    { name: 'toggle again closes', steps: (o) => { o.toggle('a'); o.toggle('a'); }, want: [] },
    { name: 'boxes open independently', steps: (o) => { o.toggle('a'); o.toggle('b'); }, want: ['a', 'b'] },
    { name: 'closing one leaves the rest', steps: (o) => { o.toggle('a'); o.toggle('b'); o.toggle('a'); }, want: ['b'] },
    { name: 'clear closes all', steps: (o) => { o.toggle('a'); o.toggle('b'); o.clear(); }, want: [] },
  ];
  it.each(cases)('$name', ({ steps, want }) =>
    createRoot((dispose) => {
      const o = createOpenBoxes();
      steps(o);
      expect([...o.open()].sort()).toEqual(want);
      dispose();
    }));
});
