// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';

// Each scan answers when the test says so.
const applied = vi.hoisted(() => ({ summary: '' }));
const scans = vi.hoisted(() => {
  const pending = new Map<string, () => void>();
  (window as unknown as { go: unknown }).go = { main: { App: {
    ScanForConfigs: (dir: string) => new Promise((resolve) => {
      pending.set(dir, () => resolve({ hits: [], elapsedMs: 1, scanned: 1 }));
    }),
    PickFolder: async () => '/new',
    GetImportHistory: async () => [],
    ApplyScanned: async () => applied.summary,
    LoadProjects: async () => [],
    MarkScanSeen: async () => 'ok',
  } } };
  (window as unknown as { runtime: unknown }).runtime = {};
  return pending;
});

import { setAppSettings, setScanHits, setScanModalOpen, appSettings, scanModalOpen } from '../../store';
import { notice, dismissNotice } from '../../lib/notify';
import type { ScanHit } from '../../types';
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

describe('an import from the review', () => {
  const hit: ScanHit = {
    path: '/api/yv.yaml', dir: '/api', hash: 'h', exists: false, existingCommands: 0, unchanged: false, error: '', dropped: 0,
    project: { id: 'api', name: 'api', workingDir: '/api', groups: [], commands: [{ id: 'up', label: 'Up', command: 'make up', group: '' }] },
  };

  // It can open by itself, over whatever is being clicked.
  it('cannot import the moment it opens, each time it opens', () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    setScanHits([hit]);
    render(() => <ScanModal />);
    const button = () => screen.getByText<HTMLButtonElement>('Import 1 project');
    for (let opening = 0; opening < 2; opening++) {
      setScanModalOpen(false);
      setScanHits([hit]);
      setScanModalOpen(true);
      expect(button().disabled).toBe(true);
      vi.advanceTimersByTime(500);
      expect(button().disabled).toBe(false);
    }
  });

  it.each([
    {
      name: 'says which files failed, as the dialog closes at once',
      summary: 'Imported nothing — 1 failed: api: duplicate command id "up"',
      shown: 'Imported nothing — 1 failed: api: duplicate command id "up"',
    },
    { name: 'says nothing more when everything landed', summary: 'Imported: added 1', shown: undefined },
  ])('$name', async ({ summary, shown }) => {
    applied.summary = summary;
    setScanHits([hit]);
    setScanModalOpen(true);
    render(() => <ScanModal />);

    const button = screen.getByText<HTMLButtonElement>('Import 1 project');
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);

    await vi.waitFor(() => expect(scanModalOpen()).toBe(false));
    expect(notice()).toBe(shown);
    if (shown) dismissNotice();
  });
});
