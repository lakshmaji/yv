// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = {
    main: { App: { GetMetricsStorageInfo: async () => null, GetDefaultDeviceName: async () => 'laptop' } },
  };
  return { paused: 0 };
});

vi.mock('../../lib/audio', async (original) => ({
  ...(await original<typeof import('../../lib/audio')>()),
  playClip: async () => ({ pause: () => { fake.paused++; }, play: async () => {}, onended: null }),
}));

import { appSettings, setAppSettings, setSettingsModalOpen } from '../../store';
import type { AppSettings } from '../../types';
import SettingsModal from './SettingsModal';

afterEach(cleanup);

describe('the status bar setting', () => {
  it.each([
    { name: 'starts ticked, and unticking saves it hidden', hidden: false, saved: true },
    { name: 'starts unticked when hidden, and ticking brings it back', hidden: true, saved: false },
  ])('$name', async ({ hidden, saved }) => {
    const payloads: AppSettings[] = [];
    Object.assign((window as unknown as { go: { main: { App: object } } }).go.main.App, {
      SaveSettings: async (s: AppSettings) => {
        payloads.push(s);
        return 'ok';
      },
      GetSettings: async () => payloads.at(-1),
    });
    setAppSettings({ ...appSettings(), statusBarHidden: hidden });
    setSettingsModalOpen(true);
    render(() => <SettingsModal />);

    const box = screen.getByRole('checkbox', { name: /^Show the status bar/ }) as HTMLInputElement;
    expect(box.checked).toBe(!hidden);
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(payloads.map((p) => p.statusBarHidden)).toEqual([saved]));
  });
});

describe('previewing a clip', () => {
  it('stops when the dialog is closed with Escape', async () => {
    setAppSettings({ ...appSettings(), audioClips: ['/sounds/roar.mp3'] });
    setSettingsModalOpen(true);
    render(() => <SettingsModal />);
    fireEvent.click(screen.getByTitle('Play this clip'));
    await vi.waitFor(() => expect(screen.getByTitle('Pause')).toBeTruthy());

    // What the app's Escape handler does.
    setSettingsModalOpen(false);
    expect(fake.paused).toBe(1);
  });
});
