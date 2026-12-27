// @vitest-environment jsdom
// Running commands against the real store, with only Go and its events faked.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandConfig, Project } from '../types';

const fake = vi.hoisted(() => {
  const listeners = new Map<string, (arg: unknown) => void>();
  const state = {
    runs: [] as { cmd: string; dir: string; project: string }[],
    saved: [] as unknown[],
    missing: new Set<string>(),
    picked: '/picked',
    picks: 0,
    onRun: (_cmd: string) => {},
  };
  const App = {
    ExecuteCommand: async (cmd: CommandConfig, dir: string, runID: string, project: string) => {
      state.runs.push({ cmd: cmd.id, dir, project });
      state.onRun(cmd.id);
      setTimeout(() => listeners.get(`done:${cmd.id}:${runID}`)?.({ exitCode: 0 }), 0);
      return 'ok';
    },
    CheckPath: async (path: string) => !state.missing.has(path),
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

import { projects, setProjects, setSelectedGroup, setSelectedId } from '../store';
import { runCommand, runShortcut } from './commands';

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
  Object.assign(fake, { runs: [], saved: [], missing: new Set(), picks: 0, onRun: () => {} });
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
});

describe('a missing folder', () => {
  it('is asked for and remembered for the command\'s group', async () => {
    fake.missing.add('/shop/api');
    await runCommand(serve, 'p');
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/picked', project: 'p' }]);
    expect((fake.saved[0] as Project[])[0].groupPaths).toEqual({ api: '/picked', web: '/shop/web' });
  });

  it('is not asked for when the command has its own folder', async () => {
    fake.missing.add('/shop/api');
    await runCommand({ ...serve, workingDir: '/own' }, 'p');
    expect(fake.picks).toBe(0);
    expect(fake.runs).toEqual([{ cmd: 'c1', dir: '/own', project: 'p' }]);
  });
});
