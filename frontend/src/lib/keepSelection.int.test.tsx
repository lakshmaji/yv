// @vitest-environment jsdom
import { createRoot } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

import { selectedId, setProjects, setSelectedId } from '../store';
import { keepAProjectSelected } from './keepSelection';

const project = (id: string) => ({ id, name: id, workingDir: '/' + id, groups: [], commands: [] });

describe('the selected project', () => {
  it('is the first one when the one showing is not there', () => {
    const dispose = createRoot((d) => {
      keepAProjectSelected();
      return d;
    });
    setProjects([]);
    setSelectedId(null);
    expect(selectedId()).toBeNull();
    setProjects([project('a'), project('b')]); // an import into an empty list
    expect(selectedId()).toBe('a');
    setSelectedId('b');
    expect(selectedId()).toBe('b');
    setProjects([project('a')]); // the selected one is gone
    expect(selectedId()).toBe('a');
    dispose();
  });
});
