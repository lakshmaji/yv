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
import SettingsModal from './SettingsModal';

afterEach(cleanup);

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
