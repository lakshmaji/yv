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

import { activeEnv, maximizedCmd, setAppMode, setMaximizedCmd, setProjectEnvs, setSelectedId } from '../store';
import { appKeydown } from '../lib/appKeys';
import { notice } from '../lib/notify';
import EnvSelector from './EnvSelector';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.removeEventListener('keydown', appKeydown);
  setMaximizedCmd(null);
  setAppMode('commands');
});

const menu = () => screen.queryByText('⚙ Manage environments…');
const escape = () => fireEvent.keyDown(document.body, { key: 'Escape' });

describe('leaving the environment menu', () => {
  const open = () => {
    setMaximizedCmd('shop/serve');
    document.addEventListener('keydown', appKeydown);
    render(() => <EnvSelector />);
    fireEvent.click(screen.getByTitle('Active environment'));
  };

  // A maximized terminal is behind the menu: one Escape, one thing closed.
  it('Escape closes it and nothing else', () => {
    open();
    escape();
    expect(menu()).toBeNull();
    expect(maximizedCmd()).toBe('shop/serve');
    escape();
    expect(maximizedCmd()).toBeNull();
  });

  it('goes with its view, taking no Escape from the next one', () => {
    open();
    setAppMode('board');
    expect(menu()).toBeNull();
    // Nobody answered it, so the board may.
    expect(escape()).toBe(true);
  });
});

describe('switching environment', () => {
  // Commands run with what Go has saved, so showing the new one would name the
  // wrong environment on the next run.
  it('goes back to the saved environment when the switch is not saved', async () => {
    setSelectedId('shop');
    setProjectEnvs(structuredClone(stored));
    render(() => <EnvSelector />);
    fireEvent.click(screen.getByTitle('Active environment'));
    fireEvent.click(screen.getByText('prod'));
    await vi.waitFor(() => expect(notice()).toContain('Save failed'));
    await vi.waitFor(() => expect(activeEnv()?.name).toBe('local'));
  });
});
