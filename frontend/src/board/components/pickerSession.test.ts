import { describe, expect, it } from 'vitest';
import { pickerSession } from './pickerSession';

describe('pickerSession', () => {
  // Each step is an input on a field (a string) or the picker closing ('end');
  // `same` says whether the last two inputs share an undo step.
  const cases: { name: string; steps: string[]; same: boolean }[] = [
    { name: 'a drag is one undo step', steps: ['color:a', 'color:a'], same: true },
    { name: 'a second use after closing is its own step', steps: ['color:a', 'end', 'color:a'], same: false },
    { name: 'another field is its own step', steps: ['color:a', 'color:b'], same: false },
    { name: 'back to the first field is a new step', steps: ['color:a', 'color:b', 'color:a'], same: false },
    { name: 'closing twice changes nothing more', steps: ['color:a', 'end', 'end', 'color:a', 'color:a'], same: true },
  ];
  it.each(cases)('$name', ({ steps, same }) => {
    const s = pickerSession();
    const keys: string[] = [];
    for (const step of steps) {
      if (step === 'end') s.end();
      else keys.push(s.key(step));
    }
    const [a, b] = keys.slice(-2);
    expect(a === b).toBe(same);
  });

  it('two pickers, or one remounted, never share a key', () => {
    expect(pickerSession().key('color:a')).not.toBe(pickerSession().key('color:a'));
  });
});
