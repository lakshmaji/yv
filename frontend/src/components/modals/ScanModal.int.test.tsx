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
