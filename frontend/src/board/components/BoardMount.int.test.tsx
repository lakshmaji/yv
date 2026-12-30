// The board mounted on a host that is not Go: all a host has to do is answer
// the port.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardHost } from '../ports';
import BoardMount from './BoardMount';
import { localPanels } from './panels';

beforeEach(() => {
  // jsdom has no 2D context; the surfaces already skip painting without one.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const host = (over: Partial<BoardHost> = {}): BoardHost => ({
  LoadBoardSnapshot: async () => ({ data: '' }),
  SaveBoardSnapshot: async () => 'ok',
  SetAsideBoardSnapshot: async () => '',
  ImportBoard: async () => ({}),
  ExportBoard: async () => '',
  ListBoardComponents: async () => [],
  SaveBoardComponent: async () => '',
  DeleteBoardComponent: async () => '',
  PickBoardComponentIcon: async () => ({}),
  ...over,
});

const mount = (h: BoardHost) => render(() => <BoardMount host={h} panels={localPanels()} active={() => true} />);

describe('BoardMount', () => {
  it.each<{ name: string; over: Partial<BoardHost>; shows: RegExp }>([
    { name: 'boots on any host that answers the port', over: {}, shows: /Open the AWS sample/ },
    {
      name: 'says why when the host cannot load',
      over: { LoadBoardSnapshot: () => Promise.reject(new Error('storage is blocked')) },
      shows: /could not be opened: storage is blocked/,
    },
    {
      name: 'shows the notice a host loads with',
      over: { LoadBoardSnapshot: async () => ({ data: '', notice: 'kept your old boards aside' }) },
      shows: /kept your old boards aside/,
    },
  ])('$name', async ({ over, shows }) => {
    mount(host(over));
    expect(await screen.findByText(shows, {}, { timeout: 20000 })).toBeTruthy();
  });

  it('saves what is made through the host', async () => {
    const save = vi.fn(async (_b64: string) => 'ok');
    mount(host({ SaveBoardSnapshot: save }));
    fireEvent.click(await screen.findByText('Open the AWS sample', {}, { timeout: 20000 }));

    // The persister waits for changes to settle before it dumps the database.
    await waitFor(() => expect(save).toHaveBeenCalled(), { timeout: 20000 });
    expect(save.mock.calls[0][0].length).toBeGreaterThan(1000);
  });
});
