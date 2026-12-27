// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@solidjs/testing-library';
import type { ActivityHeatmap as Activity } from '../../types';
import ActivityHeatmap from './ActivityHeatmap';
import StatTiles from './StatTiles';

afterEach(cleanup);

/** What Go answers when only `days` days of history are kept. */
function kept(days: number): Activity {
  const list = Array.from({ length: days }, (_, i) => ({ date: `2026-01-${i}`, total: [2, 1][i] ?? 0, success: [2, 1][i] ?? 0, fail: 0, stopped: 0, durMs: 0 }));
  return { from: list[0].date, to: list[days - 1].date, max: 2, total: 3, days: list };
}

describe('the activity captions', () => {
  it.each([
    { days: 30, runs: 'last 30 days', active: 'of the last 30 days', summary: '3 runs · 2 active days in the last 30 days' },
    { days: 365, runs: 'last year', active: 'of the last year', summary: '3 runs · 2 active days in the last year' },
  ])('say what $days days of history cover', ({ days, runs, active, summary }) => {
    const activity = kept(days);
    render(() => (
      <>
        <StatTiles metrics={null} activity={activity} />
        <ActivityHeatmap data={activity} />
      </>
    ));

    expect(screen.getByText(runs)).toBeTruthy();
    expect(screen.getByText(active)).toBeTruthy();
    expect(document.querySelector('.heat-summary')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(summary);
  });

  it('count one run and one day as one', () => {
    const activity = kept(30);
    activity.days[0].total = 1;
    activity.days[1].total = 0;
    render(() => <ActivityHeatmap data={activity} />);
    expect(document.querySelector('.heat-summary')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('1 run · 1 active day in the last 30 days');
  });
});
