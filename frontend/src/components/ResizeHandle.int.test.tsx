// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import ResizeHandle from './ResizeHandle';

afterEach(cleanup);

describe('dragging a column edge', () => {
  const cases: { name: string; to: number; width: number }[] = [
    { name: 'follows the pointer', to: 260, width: 260 },
    { name: 'stops before the handle can leave the window', to: 2000, width: 420 },
    { name: 'keeps the column wide enough to grab', to: 0, width: 80 },
  ];
  it.each(cases)('$name', ({ to, width }) => {
    let w = 220;
    const { container } = render(() => (
      <ResizeHandle id="rh" getWidth={() => w} setWidth={(n) => { w = n; }} onResize={() => {}} />
    ));
    // Held, or WebKit starts a selection that cancels the drag.
    expect(fireEvent.mouseDown(container.querySelector('#rh')!, { clientX: 220 })).toBe(false);
    fireEvent.mouseMove(document, { clientX: to });
    fireEvent.mouseUp(document);
    expect(w).toBe(width);
  });
});
