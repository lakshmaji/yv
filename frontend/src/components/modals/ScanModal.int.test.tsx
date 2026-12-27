// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

// Each scan answers when the test says so.
const scans = vi.hoisted(() => {
  const pending = new Map<string, () => void>();
  (window as unknown as { go: unknown }).go = { main: { App: {
    ScanForConfigs: (dir: string) => new Promise((resolve) => {
      pending.set(dir, () => resolve({ hits: [], elapsedMs: 1, scanned: 1 }));
    }),
    PickFolder: async () => '/new',
    GetImportHistory: async () => [],
  } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return pending;
});

import { setAppSettings, setScanHits, setScanModalOpen, appSettings } from '../../store';
import ScanModal from './ScanModal';

afterEach(() => {
  cleanup();
  setScanModalOpen(false);
  scans.clear();
});

const found = () => screen.queryByText(/No yv\.yaml files under/)?.textContent;

describe('a scan overtaken by another', () => {
  it('shows the folder picked last, however long the first takes', async () => {
    setAppSettings({ ...appSettings(), scanDir: '/old' });
    setScanHits([]);
    setScanModalOpen(true);
    render(() => <ScanModal />);
    fireEvent.click(screen.getByText(/Browse/));
    await vi.waitFor(() => expect(scans.has('/new')).toBe(true));

    scans.get('/old')!();
    await Promise.resolve();
    expect(screen.getByText('Scanning…')).toBeTruthy();
    expect(found()).toBeUndefined();

    scans.get('/new')!();
    await vi.waitFor(() => expect(found()).toBe('No yv.yaml files under /new.'));
  });

  it('keeps a scan from a closed dialog out of the next one', async () => {
    setAppSettings({ ...appSettings(), scanDir: '/old' });
    setScanHits([]);
    setScanModalOpen(true);
    render(() => <ScanModal />);
    setScanModalOpen(false);
    setAppSettings({ ...appSettings(), scanDir: '' });
    setScanModalOpen(true);

    scans.get('/old')!();
    await new Promise((r) => setTimeout(r));
    expect(found()).toBeUndefined();
  });
});

describe('two files for one project', () => {
  const found = (path: string) => ({
    path, dir: path.replace('/yv.yaml', ''), hash: path, exists: false,
    project: { id: 'shop', name: 'Shop', workingDir: '/x', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '' }] },
  });

  it('lets only one of them be ticked, and says why', () => {
    setScanHits([found('/code/shop/yv.yaml'), found('/code/shop-copy/yv.yaml')]);
    setScanModalOpen(true);
    render(() => <ScanModal />);
    const ticks = () => screen.getAllByRole<HTMLInputElement>('checkbox').map((c) => c.checked);
    expect(ticks()).toEqual([true, false]);
    expect(screen.getByText('Same project as /code/shop-copy/yv.yaml: only one can be imported.')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    expect(ticks()).toEqual([false, true]);
    fireEvent.click(screen.getByText('Select all'));
    expect(ticks()).toEqual([true, false]);
  });
});

describe('the review of a found config', () => {
  it('says where a command runs when not in the config folder', () => {
    setScanHits([{
      path: '/repo/yv.yaml', dir: '/repo', hash: 'h', exists: false,
      project: {
        id: 'shop', name: 'Shop', workingDir: '/repo', groups: [], commands: [
          { id: 'up', label: 'Up', command: 'make up', group: '' },
          { id: 'wipe', label: 'Wipe', command: 'rm -rf build', group: '', workingDir: '/Users/me/Documents' },
        ],
      },
    }]);
    setScanModalOpen(true);
    render(() => <ScanModal />);
    fireEvent.click(screen.getByTitle('Show the commands this file defines'));

    expect(screen.getAllByText(/^runs in/).map((el) => el.textContent)).toEqual(['runs in /Users/me/Documents']);
  });
});
