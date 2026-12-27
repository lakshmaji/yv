// WebKit moves the caret to the start of a number field whose text changes
// under it, so "0.5" typed here used to be stored as 50. jsdom has no caret:
// what is asserted is that the text is left alone while it reads as the number.
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';
import NumberInput from './NumberInput';

afterEach(cleanup);

/** A field over one stored number, which refuses a negative one. */
function field(start: number, empty?: number) {
  const [stored, setStored] = createSignal(start);
  const { container } = render(() => <NumberInput value={stored()} empty={empty} onNumber={(n) => n >= 0 && setStored(n)} />);
  return { input: container.querySelector('input')!, stored, setStored };
}

describe('NumberInput', () => {
  const cases: { name: string; typed: string[]; empty?: number; stored: number; kept: string; left: string }[] = [
    { name: 'a number is stored', typed: ['7'], stored: 7, kept: '7', left: '7' },
    { name: 'text that reads as the number is not rewritten', typed: ['0.50'], stored: 0.5, kept: '0.50', left: '0.5' },
    { name: 'nor a leading zero', typed: ['05'], stored: 5, kept: '05', left: '5' },
    { name: 'a half-typed number is left to be finished', typed: [''], stored: 3, kept: '', left: '3' },
    { name: 'a refused one stays to be corrected', typed: ['-2'], stored: 3, kept: '-2', left: '3' },
    { name: 'an emptied field can mean a number', typed: [''], empty: 0, stored: 0, kept: '', left: '0' },
    { name: 'and be typed into again', typed: ['', '05'], empty: 0, stored: 5, kept: '05', left: '5' },
  ];
  it.each(cases)('$name', ({ typed, empty, stored: want, kept, left }) => {
    const f = field(3, empty);
    expect(f.input.value).toBe('3');
    for (const value of typed) fireEvent.input(f.input, { target: { value } });
    expect(f.stored()).toBe(want);
    expect(f.input.value).toBe(kept);
    fireEvent.blur(f.input);
    expect(f.input.value).toBe(left);
  });

  it('shows a number changed from outside', () => {
    const f = field(3);
    f.setStored(12);
    expect(f.input.value).toBe('12');
  });

  it('shows a number that an emptied field would also mean', () => {
    const f = field(0, 0);
    expect(f.input.value).toBe('0');
  });
});
