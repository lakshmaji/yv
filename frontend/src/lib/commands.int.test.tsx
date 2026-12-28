// @vitest-environment jsdom
// Running commands against the real store, with only Go and its events faked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandConfig, Project } from '../types';
import { GATHER_MS } from './outputLines';

const fake = vi.hoisted(() => {
  const listeners = new Map<string, (arg: unknown) => void>();
  const state = {
    runs: [] as { cmd: string; dir: string; project: string }[],
    saved: [] as unknown[],
    stops: [] as string[],
    missing: new Set<string>(),
    picked: '/picked',
    picks: 0,
    onRun: (_cmd: string) => {},
    // Events to send for a run instead of a plain success, in order.
    script: null as null | [event: 'output' | 'done' | 'post-done', arg: unknown][],
    // Go reports a stopped run done, here as one that traps the signal does.
    stopExits: false,
  };
  const App = {
    ExecuteCommand: async (cmd: CommandConfig, dir: string, runID: string, project: string) => {
      // Go runs a command in its own folder when it has one.
      state.runs.push({ cmd: cmd.id, dir: cmd.workingDir || dir, project });
      state.onRun(cmd.id);
      const events = state.script ?? [['done', { exitCode: 0 }]];
      // Go names events by project and command (runner.Key).
      setTimeout(() => {
        for (const [event, arg] of events) listeners.get(`${event}:${project}\u001f${cmd.id}:${runID}`)?.(arg);
      }, 0);
      return 'ok';
    },
    CheckPath: async (path: string) => !state.missing.has(path),
    StopCommand: async (key: string) => {
      state.stops.push(key);
      if (state.stopExits) {
        for (const [name, cb] of listeners) if (name.startsWith(`done:${key}:`)) cb({ exitCode: 0 });
      }
      return 'stopping';
    },
    PickFolder: async () => {
      state.picks++;
      return state.picked;
    },
    SaveProjects: async (projects: unknown) => {
      state.saved.push(JSON.parse(JSON.stringify(projects)));
      return 'ok';
    },
  };
  const runtime = {
    EventsOn: (name: string, cb: (arg: unknown) => void) => {
      listeners.set(name, cb);
      return () => listeners.delete(name);
    },
  };
  (window as unknown as { go: unknown }).go = { main: { App } };
  (window as unknown as { runtime: unknown }).runtime = runtime;
  return state;
});

import { getCmdState, getShortcutState, projects, setProjects, setSelectedGroup, setSelectedId, updateCmdState } from '../store';
import { runCommand, runShortcut, stopShortcut } from './commands';
import { runKey } from './runKey';

const c1 = runKey('p', 'c1');

const serve: CommandConfig = { id: 'c1', label: 'Serve', command: 'go run .', group: 'api' };
const site: CommandConfig = { id: 'c2', label: 'Site', command: 'bun dev', group: 'web' };
const fixture = (): Project[] => [
  {
    id: 'p', name: 'shop', workingDir: '/shop', groups: ['api', 'web'],
    groupPaths: { api: '/shop/api', web: '/shop/web' },
    commands: [serve, site],
    shortcuts: [{ id: 's', name: 'Everything', commandIds: ['c1', 'c2'] }],
  },
  { id: 'q', name: 'docs', workingDir: '/docs', groups: [], commands: [] },
];

beforeEach(() => {
  Object.assign(fake, { runs: [], saved: [], stops: [], missing: new Set(), picks: 0, picked: '/picked', onRun: () => {}, script: null, stopExits: false });
  setProjects(fixture());
  setSelectedId('p');
  setSelectedGroup('All');
});

const bothSteps = [
  { cmd: 'c1', dir: '/shop/api', project: 'p' },
  { cmd: 'c2', dir: '/shop/web', project: 'p' },
];

describe('a shortcut', () => {
  it('runs each command in its own group folder, whichever group is selected', async () => {
    setSelectedGroup('web');
    await runShortcut(projects[0].shortcuts![0]);
    expect(fake.runs).toEqual(bothSteps);
  });

  // The second step used to take the newly selected project's folder, and its
  // environment variables with it.
  it('stays in its own project when another is selected between steps', async () => {
    fake.onRun = (cmd) => {
      if (cmd === 'c1') {
        setSelectedId('q');
        setSelectedGroup('All');
      }
    };
    await runShortcut(projects[0].shortcuts![0]);
    expect(fake.runs).toEqual(bothSteps);
  });

  // A server that traps SIGTERM exits 0 when stopped; the next step, a deploy
  // say, then started right after the user pressed Stop.
  it('goes no further when a step is stopped, though it exits cleanly', async () => {
    fake.onRun = (cmd) => {
      if (cmd === 'c1') updateCmdState(c1, (s) => ({ ...s, stopped: true }));
    };
    await runShortcut(projects[0].shortcuts![0]);
    expect(fake.runs.map((r) => r.cmd)).toEqual(['c1']);
    expect(getShortcutState(runKey('p', 's'))).toMatchObject({ finalState: 'failed', steps: { 0: 'failed', 1: 'skipped' } });
  });

  // Its only Stop was on the step's row, which another group may hide.
  it('stops its running step and goes no further', async () => {
    Object.assign(fake, { script: [], stopExits: true });
    const done = runShortcut(projects[0].shortcuts![0]);
    await vi.waitFor(() => expect(fake.runs).toHaveLength(1));
    await stopShortcut(projects[0].shortcuts![0], projects[0]);
    await done;
    expect(fake.stops).toEqual([c1]);
    expect(fake.runs.map((r) => r.cmd)).toEqual(['c1']);
    expect(getShortcutState(runKey('p', 's'))).toMatchObject({ running: false, finalState: 'failed' });
  });

  // Its step's listeners were dropped without a word, so it stayed running,
  // its Run button disabled, until the app was restarted.
  it('ends, as stopped, when its step is run again from elsewhere', async () => {
    fake.script = [];
    void runShortcut(projects[0].shortcuts![0]);
    await vi.waitFor(() => expect(fake.runs).toHaveLength(1));
    void runCommand(serve, 'p');
    await vi.waitFor(() => expect(getShortcutState(runKey('p', 's')).running).toBe(false));
    expect(getShortcutState(runKey('p', 's'))).toMatchObject({ finalState: 'failed', steps: { 0: 'failed', 1: 'skipped' } });
    expect(getCmdState(c1).running).toBe(true);
  });
});

// Two repos whose yv.yaml both declare `up` had one row between them: running
// one stopped the other and took over its output.
describe('the same command id in two projects', () => {
  afterEach(() => vi.useRealTimers());

  it('is two runs, each with its own output', async () => {
    vi.useFakeTimers();
    setProjects(fixture().map((p) => (p.id === 'q' ? { ...p, commands: [{ ...serve, group: '' }] } : p)));
    fake.script = [['output', 'from shop']];
    void runCommand(serve, 'p');
    await vi.advanceTimersByTimeAsync(GATHER_MS * 2);
    fake.stops = [];
    fake.script = [['output', 'from docs']];
    void runCommand({ ...serve, group: '' }, 'q');
    await vi.advanceTimersByTimeAsync(GATHER_MS * 2);

    expect(fake.stops).toEqual([]);
    expect(getCmdState(c1)).toMatchObject({ running: true, lines: ['from shop'] });
    expect(getCmdState(runKey('q', 'c1'))).toMatchObject({ running: true, lines: ['from docs'] });
  });
});

describe('a missing folder', () => {
  it('is asked for and remembered for the command\'s group', async () => {
    fake.missing.add('/shop/api');
    await runCommand(serve, 'p');
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/picked', project: 'p' }]);
    expect((fake.saved[0] as Project[])[0].groupPaths).toEqual({ api: '/picked', web: '/shop/web' });
  });

  // A moved checkout was saved as the folder of one group, so every other
  // group kept asking and the header kept the old path.
  it('replaces the project folder when the group has none of its own', async () => {
    setProjects(fixture().map((p) => (p.id === 'p' ? { ...p, groupPaths: { web: '/shop/web' } } : p)));
    fake.missing.add('/shop');
    await runCommand(serve, 'p');
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/picked', project: 'p' }]);
    const saved = (fake.saved[0] as Project[])[0];
    expect(saved.workingDir).toBe('/picked');
    expect(saved.groupPaths).toEqual({ web: '/shop/web' });
  });

  it('leaves the command as never run when the picker is cancelled', async () => {
    fake.missing.add('/shop/api');
    fake.picked = '';
    await runCommand(serve, 'p');
    expect(fake.runs).toEqual([]);
    expect(getCmdState(c1)).toMatchObject({ running: false, exitCode: null, collapsed: true });
  });

  // Cleared in the project's settings, or imported without one: the command ran
  // wherever the app itself was started from.
  it('is asked for when the project has no folder at all', async () => {
    setProjects(fixture().map((p) => (p.id === 'p' ? { ...p, workingDir: '', groupPaths: {} } : p)));
    await runCommand(serve, 'p');
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/picked', project: 'p' }]);
    expect((fake.saved[0] as Project[])[0].workingDir).toBe('/picked');
  });

  it('is not asked for when the command has its own folder', async () => {
    fake.missing.add('/shop/api');
    await runCommand({ ...serve, workingDir: '/own' }, 'p');
    expect(fake.picks).toBe(0);
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/own', project: 'p' }]);
  });
});

describe('a relative folder', () => {
  // It ran in that folder under wherever the app was started from.
  it.each<{ name: string; own?: string; group: string; want: string }>([
    { name: 'of the command is inside the project\'s', own: 'tools', group: 'web', want: '/shop/tools' },
    { name: 'of the group is too', group: 'docs', want: '/shop/docs' },
  ])('$name', async ({ own, group, want }) => {
    setProjects(fixture().map((p) => (p.id === 'p' ? { ...p, groupPaths: { docs: 'docs' } } : p)));
    await runCommand({ ...serve, group, workingDir: own }, 'p');
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: want, project: 'p' }]);
    expect(fake.picks).toBe(0);
  });
});

describe('how long a run took', () => {
  afterEach(() => vi.useRealTimers());

  it('is timed from the start to the result', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fake.onRun = () => vi.setSystemTime(Date.now() + 4200);
    await runCommand(serve, 'p');
    expect(getCmdState(c1).tookMs).toBe(4200);
  });
});

describe('output', () => {
  afterEach(() => vi.useRealTimers());

  it('shows while the command runs, and not after it is run again', async () => {
    vi.useFakeTimers();
    fake.script = [['output', 'first run']];
    void runCommand(serve, 'p');
    await vi.advanceTimersByTimeAsync(GATHER_MS * 2);
    expect(getCmdState(c1).lines).toEqual(['first run']);
    fake.script = [['output', 'never shown']];
    void runCommand(serve, 'p');
    // Delivered, and still waiting to be shown when the run is replaced.
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.runs).toHaveLength(2);
    expect(getCmdState(c1).lines).toEqual([]);
    fake.script = [['output', 'third run'], ['done', { exitCode: 0 }]];
    const third = runCommand(serve, 'p');
    await vi.advanceTimersByTimeAsync(GATHER_MS * 2);
    await third;
    expect(getCmdState(c1).lines).toEqual(['third run']);
  });
});

describe('a run that could not start', () => {
  const cases = [
    { name: 'shows why', stopped: false, lines: ['ERROR: folder /gone does not exist'] },
    { name: 'says nothing when it was stopped', stopped: true, lines: [] as string[] },
  ];

  it.each(cases)('$name', async ({ stopped, lines }) => {
    fake.script = [['done', { exitCode: -1, error: 'folder /gone does not exist' }]];
    if (stopped) fake.onRun = () => updateCmdState(c1, (s) => ({ ...s, stopped: true }));
    await runCommand(serve, 'p');
    expect(getCmdState(c1).lines).toEqual(lines);
  });
});

describe('a command with post-commands', () => {
  const hooked = { ...serve, id: 'h', postCommands: [{ command: 'notify' }] };
  const cases: { name: string; script: NonNullable<typeof fake.script>; lines: string[]; exitCode: number | null; running: boolean; step: number }[] = [
    {
      // Its own exit used to drop the listeners, losing this output.
      name: 'keeps their output after it has exited',
      script: [['done', { exitCode: 0 }], ['output', 'notified'], ['post-done', { exitCode: 0 }]],
      lines: ['notified'], exitCode: 0, running: false, step: 0,
    },
    {
      name: 'fails when they do',
      script: [['done', { exitCode: 0 }], ['post-done', { exitCode: 1 }]],
      lines: [], exitCode: 1, running: false, step: 1,
    },
    {
      name: 'reports its own failure over the post-commands being skipped',
      script: [['done', { exitCode: 2 }], ['post-done', { exitCode: -1 }]],
      lines: [], exitCode: 2, running: false, step: 2,
    },
    {
      name: 'counts as a finished step once they pass, while it keeps running',
      script: [['post-done', { exitCode: 0 }]],
      lines: [], exitCode: null, running: true, step: 0,
    },
    {
      name: 'is still running until they finish',
      script: [['done', { exitCode: 0 }]],
      lines: [], exitCode: null, running: true, step: -1,
    },
  ];
  it.each(cases)('$name', async ({ script, lines, exitCode, running, step }) => {
    fake.script = script;
    let settled = -1;
    void runCommand(hooked, 'p').then((code) => { settled = code; });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const s = getCmdState(runKey('p', 'h'));
    expect({ lines: s.lines, exitCode: s.exitCode, running: s.running, step: settled })
      .toEqual({ lines, exitCode, running, step });
  });
});
