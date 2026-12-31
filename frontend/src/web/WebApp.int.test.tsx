// The web shell round the board, on a host that is not Go. Nothing here sets
// window.go or window.runtime: reaching for either would fail.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardHost } from '../board/ports';
import { localPanels } from '../board/components/panels';
import { saveBeforeQuit } from '../lib/quitFlush';
import WebApp from './WebApp';

const host: BoardHost = {
  LoadBoardSnapshot: async () => ({ data: '' }),
  SaveBoardSnapshot: async () => 'ok',
  SetAsideBoardSnapshot: async () => '',
  ImportBoard: async () => ({}),
  ExportBoard: async () => '',
  ListBoardComponents: async () => [],
  SaveBoardComponent: async () => '',
  DeleteBoardComponent: async () => '',
  PickBoardComponentIcon: async () => ({}),
};

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mount = () => render(() => <WebApp host={host} panels={localPanels()} />);

describe('WebApp', () => {
  it('shows the board alone, without Go', async () => {
    mount();
    // Nothing of the shell's own takes room from it.
    expect(document.querySelector('footer')).toBeNull();
    fireEvent.click(await screen.findByText('Open the AWS sample', {}, { timeout: 20000 }));
    await waitFor(() => expect(document.querySelectorAll('.node-card').length).toBeGreaterThan(0), { timeout: 20000 });
    expect((window as { go?: unknown }).go).toBeUndefined();
  });

  it.each<{ name: string; visibility: DocumentVisibilityState; fire: () => void; saves: number }>([
    { name: 'saves when the tab is hidden', visibility: 'hidden', fire: () => document.dispatchEvent(new Event('visibilitychange')), saves: 1 },
    { name: 'saves nothing when it comes back', visibility: 'visible', fire: () => document.dispatchEvent(new Event('visibilitychange')), saves: 0 },
    { name: 'saves as the page is left', visibility: 'visible', fire: () => window.dispatchEvent(new Event('pagehide')), saves: 1 },
  ])('$name', ({ visibility, fire, saves }) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
    const save = vi.fn(async () => {});
    const release = saveBeforeQuit(save);
    mount();
    fire();
    release();
    expect(save).toHaveBeenCalledTimes(saves);
  });

  it.each<{ name: string; unsaved: boolean }>([
    { name: 'asks before closing over a change not saved yet, and saves it', unsaved: true },
    { name: 'closes without asking when everything is saved', unsaved: false },
  ])('$name', ({ unsaved }) => {
    const save = vi.fn(async () => {});
    const release = saveBeforeQuit(save, () => unsaved);
    mount();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    release();
    expect(e.defaultPrevented).toBe(unsaved);
    expect(save).toHaveBeenCalledTimes(unsaved ? 1 : 0);
  });

  // A field commits when it loses focus, so until then nothing counts it.
  it('commits the field being typed in before deciding whether to ask', () => {
    const field = document.body.appendChild(document.createElement('input'));
    let changed = false;
    field.addEventListener('blur', () => (changed = true));
    const release = saveBeforeQuit(async () => {}, () => changed);
    mount();
    field.focus();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    release();
    field.remove();
    expect(e.defaultPrevented).toBe(true);
  });

  it('stops listening once it is gone', () => {
    const save = vi.fn(async () => {});
    const release = saveBeforeQuit(save);
    mount();
    cleanup();
    window.dispatchEvent(new Event('pagehide'));
    release();
    expect(save).not.toHaveBeenCalled();
  });
});
