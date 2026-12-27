// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import { guardBackdrops } from './backdrops';

let unguard = () => {};
afterEach(() => {
  unguard();
  cleanup();
});

describe('a click on a dialog\'s backdrop', () => {
  it.each([
    { name: 'closes it when it began there', press: '.modal-overlay', release: '.modal-overlay', closed: 1 },
    { name: 'is dropped when the drag began in a field', press: 'input', release: '.modal-overlay', closed: 0 },
    { name: 'is dropped when the drag ended in the dialog', press: '.modal-overlay', release: 'input', closed: 0 },
  ])('$name', ({ press, release, closed }) => {
    unguard = guardBackdrops();
    let closes = 0;
    render(() => (
      <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && closes++}>
        <div class="modal-box"><input /></div>
      </div>
    ));
    fireEvent.pointerDown(document.querySelector(press)!);
    fireEvent.pointerUp(document.querySelector(release)!);
    // The browser dispatches a drag's click on what both ends share.
    fireEvent.click(document.querySelector('.modal-overlay')!);
    expect(closes).toBe(closed);
  });
});
