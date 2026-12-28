// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

const go = vi.hoisted(() => {
  const state = { saves: 0, finish: () => {} };
  (window as unknown as { go: unknown }).go = { main: { App: {
    // Answers when the test says so, like a slow disk.
    SaveProjects: () => {
      state.saves++;
      return new Promise<string>((resolve) => { state.finish = () => resolve('ok'); });
    },
    PickFolder: async () => '/Users/me/code/payments-api',
  } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return state;
});

import { projects, selectedId, setProjects, setSelectedId } from '../store';
import Sidebar from './Sidebar';

beforeEach(() => {
  go.saves = 0;
  setProjects([]);
  setSelectedId(null);
});
afterEach(cleanup);

async function openForm() {
  render(() => <Sidebar onResize={() => {}} />);
  fireEvent.click(screen.getByText('+ New Project'));
  await Promise.resolve();
}
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const fill = () => {
  fireEvent.input(field('np-name'), { target: { value: 'shop' } });
  fireEvent.input(field('np-dir'), { target: { value: '/shop' } });
};

describe('the new project form', () => {
  it('starts in the name field', async () => {
    await openForm();
    expect(document.activeElement?.id).toBe('np-name');
  });

  it('creates on Enter, once however often it is pressed while saving', async () => {
    await openForm();
    fill();
    fireEvent.keyDown(field('np-dir'), { key: 'Enter' });
    expect(go.saves).toBe(1);
    fireEvent.keyDown(field('np-dir'), { key: 'Enter' });
    fireEvent.click(screen.getByText('Create'));
    expect(go.saves).toBe(1);
    go.finish();
    await vi.waitFor(() => expect(document.getElementById('new-project-form')).toBeNull());
    expect(projects.map((p) => p.name)).toEqual(['shop']);
    expect(selectedId()).toBe(projects[0].id);
  });

  const picks: { name: string; typed: string; want: string }[] = [
    { name: 'the folder names a project not yet named', typed: '', want: 'payments-api' },
    { name: 'a typed name stays', typed: 'Payments', want: 'Payments' },
  ];
  it.each(picks)('$name', async ({ typed, want }) => {
    await openForm();
    fireEvent.input(field('np-name'), { target: { value: typed } });
    fireEvent.click(screen.getByText('Browse'));
    await vi.waitFor(() => expect(field('np-dir').value).toBe('/Users/me/code/payments-api'));
    expect(field('np-name').value).toBe(want);
  });

  const keys: { name: string; key: string; on: string; open: boolean }[] = [
    { name: 'Escape closes it without creating', key: 'Escape', on: '#np-dir', open: false },
    { name: 'Enter on Cancel is left to the button', key: 'Enter', on: '#np-cancel', open: true },
  ];
  it.each(keys)('$name', async ({ key, on, open }) => {
    await openForm();
    fill();
    fireEvent.keyDown(document.querySelector(on)!, { key });
    expect(go.saves).toBe(0);
    expect(document.getElementById('new-project-form') !== null).toBe(open);
  });
});

describe('a project colour', () => {
  // It is written into style attributes, where url() would reach the network.
  it('is drawn only when it is a hex colour', () => {
    setProjects([
      { id: 'a', name: 'ok', workingDir: '/', groups: [], commands: [], labelBgColor: '#16a34a' },
      { id: 'b', name: 'bad', workingDir: '/', groups: [], commands: [], labelBgColor: 'url(https://example.com/x.png)' },
    ]);
    render(() => <Sidebar onResize={() => {}} />);
    const styles = [...document.querySelectorAll<HTMLElement>('.project-item')]
      .map((item) => [...item.querySelectorAll<HTMLElement>('.project-avatar, .project-dot, .project-name')]
        .map((el) => el.style.background));
    expect(styles).toEqual([
      ['rgb(22, 163, 74)', 'rgb(22, 163, 74)', 'rgb(22, 163, 74)'],
      ['', '', ''],
    ]);
  });
});

describe('a project avatar', () => {
  it('shows the first two characters, an emoji whole', () => {
    setProjects([
      { id: 'a', name: 'shop', workingDir: '/', groups: [], commands: [] },
      { id: 'b', name: 'a🔥b', workingDir: '/', groups: [], commands: [] },
    ]);
    render(() => <Sidebar onResize={() => {}} />);
    expect([...document.querySelectorAll('.project-avatar')].map((el) => el.textContent)).toEqual(['SH', 'A🔥']);
  });
});
