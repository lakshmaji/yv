import { describe, expect, it } from 'vitest';
import { dashError, dashLoading, loadDashboard, loadProjectEnvs, metricsResult, projectEnvs } from './store';
import { dismissNotice, notice } from './lib/notify';
import type { ActivityHeatmap, FrequencyResult, MetricsResult, ProjectEnvs } from './types';

/** Fetchers that answer only when told to. */
function held(resolution: number) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const fetchers = {
    metrics: async () => (await gate, { resolution, series: [] } as unknown as MetricsResult),
    frequency: async () => (await gate, {} as FrequencyResult),
    activity: async () => (await gate, {} as ActivityHeatmap),
  };
  return { fetchers, release };
}

describe('loadDashboard', () => {
  it('shows the range asked for last, not the one that answers last', async () => {
    const year = held(86400);
    const day = held(60);
    const first = loadDashboard(year.fetchers, { groupBy: 'command', rangeDays: 365 });
    const second = loadDashboard(day.fetchers, { groupBy: 'command', rangeDays: 1 });

    day.release();
    await second;
    year.release();
    await first;

    expect(metricsResult()?.resolution).toBe(60);
    expect(dashLoading()).toBe(false);
    expect(dashError()).toBe('');
  });

  it('keeps loading while the newest request is still out', async () => {
    const year = held(86400);
    const day = held(60);
    const first = loadDashboard(year.fetchers, { groupBy: 'command', rangeDays: 365 });
    const second = loadDashboard(day.fetchers, { groupBy: 'command', rangeDays: 1 });

    year.release();
    await first;
    expect(dashLoading()).toBe(true);
    day.release();
    await second;
    expect(dashLoading()).toBe(false);
  });
});

describe('loadProjectEnvs', () => {
  // Saving after the older answer arrived wrote one project's secrets over
  // another's.
  it('keeps the environments of the project asked for last', async () => {
    let release = () => {};
    const slow = new Promise<void>((resolve) => { release = resolve; });
    const envs = (name: string): ProjectEnvs => ({ environments: [{ id: name, name, vars: [] }], activeId: name });
    const first = loadProjectEnvs('a', async () => (await slow, envs('a')));
    const second = loadProjectEnvs('b', async () => envs('b'));
    await second;
    release();
    await first;
    expect(projectEnvs()).toEqual(envs('b'));
  });

  // Commands run without an environment then, which looks like none was ever
  // set up.
  it('says once why the environments cannot be read', async () => {
    const broken = async () => { throw '/cfg/environments.json cannot be read'; };
    await loadProjectEnvs('a', broken);
    expect(notice()).toBe('Could not load environments: /cfg/environments.json cannot be read');
    dismissNotice();
    await loadProjectEnvs('b', broken);
    expect(notice()).toBeUndefined();
    expect(projectEnvs()).toEqual({ environments: [], activeId: '' });
  });
});
