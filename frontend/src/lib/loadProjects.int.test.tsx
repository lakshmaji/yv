// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const go = vi.hoisted(() => {
  const state = { load: async (): Promise<unknown> => [] };
  (window as unknown as { go: unknown }).go = { main: { App: { LoadProjects: () => state.load() } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return state;
});

import { projects, setProjects } from '../store';
import { loadStoredProjects } from './loadProjects';
import { dismissNotice, notice } from './notify';

const stored = { id: 'p', name: 'shop', workingDir: '/shop', groups: [], commands: [] };

beforeEach(() => {
  while (notice()) dismissNotice();
  setProjects([]);
});

describe('loading the stored projects', () => {
  it('shows them', async () => {
    go.load = async () => [stored];
    await loadStoredProjects();
    expect(projects.map((p) => p.name)).toEqual(['shop']);
    expect(notice()).toBeUndefined();
  });

  // Without a word, an unreadable file looks like every project is gone.
  it('says why when the file cannot be read', async () => {
    go.load = async () => { throw '/cfg/projects.json cannot be read'; };
    await loadStoredProjects();
    expect(projects).toEqual([]);
    expect(notice()).toBe('Could not load your projects: /cfg/projects.json cannot be read');
  });
});
