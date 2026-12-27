// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

const stored = vi.hoisted(() => {
  const envs = { environments: [{ id: 'l', name: 'local', vars: [] }, { id: 'p', name: 'prod', vars: [] }], activeId: 'l' };
  (window as unknown as { go: unknown }).go = { main: { App: {
    GetEnvironments: async () => structuredClone(envs),
    SaveEnvironments: async () => 'error: disk full',
  } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return envs;
});

import { activeEnv, setProjectEnvs, setSelectedId } from '../store';
import EnvSelector from './EnvSelector';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('switching environment', () => {
  // Commands run with what Go has saved, so showing the new one would name the
  // wrong environment on the next run.
  it('goes back to the saved environment when the switch is not saved', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    setSelectedId('shop');
    setProjectEnvs(structuredClone(stored));
    render(() => <EnvSelector />);
    fireEvent.click(screen.getByTitle('Active environment'));
    fireEvent.click(screen.getByText('prod'));
    await vi.waitFor(() => expect(alert).toHaveBeenCalled());
    await vi.waitFor(() => expect(activeEnv()?.name).toBe('local'));
  });
});
