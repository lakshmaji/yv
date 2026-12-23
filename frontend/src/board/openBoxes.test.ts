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

describe('createOpenBoxes: origins', () => {
  const cases: { name: string; steps: (o: ReturnType<typeof createOpenBoxes>) => void; want: Record<string, { x: number; y: number }> }[] = [
    { name: 'opening pins the origin given', steps: (o) => o.toggle('a', { x: 5, y: 7 }), want: { a: { x: 5, y: 7 } } },
    { name: 'a box opened with none pins nothing', steps: (o) => o.toggle('a'), want: {} },
    { name: 'closing forgets it', steps: (o) => { o.toggle('a', { x: 5, y: 7 }); o.toggle('a'); }, want: {} },
    {
      name: 'opening again pins the new one',
      steps: (o) => { o.toggle('a', { x: 5, y: 7 }); o.toggle('a'); o.toggle('a', { x: 1, y: 2 }); },
      want: { a: { x: 1, y: 2 } },
    },
  ];
  it.each(cases)('$name', ({ steps, want }) =>
    createRoot((dispose) => {
      const o = createOpenBoxes();
      steps(o);
      expect(Object.fromEntries(o.origins())).toEqual(want);
      dispose();
    }));
});
