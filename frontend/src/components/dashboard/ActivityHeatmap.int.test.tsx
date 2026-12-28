// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@solidjs/testing-library';
import ActivityHeatmap from './ActivityHeatmap';

afterEach(() => {
  cleanup();
  delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
});

describe('the activity calendar', () => {
  // jsdom lays nothing out: the year is given a width, as a narrow window
  // that has to scroll it would.
  it('opens on today, at the end of the year', () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 700 });
    render(() => <ActivityHeatmap data={null} />);
    expect(document.querySelector('.heatmap-scroll')!.scrollLeft).toBe(700);
  });
});
