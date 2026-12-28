// Fit shows the whole board: no box is left under the arrow-colour legend, at
// the size the canvas has in a 900×600 window. Real PGlite and store under
// jsdom, with the two boxes' measures WebKit gives.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

const CANVAS = { left: 0, top: 0, right: 380, bottom: 418, width: 380, height: 418 };
const LEGEND = { left: 10, top: 319, right: 144, bottom: 408, width: 134, height: 89 };

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // jsdom lays nothing out.
  const sized = (dim: 'clientWidth' | 'clientHeight', px: number) => vi.spyOn(HTMLElement.prototype, dim, 'get')
    .mockImplementation(function (this: HTMLElement) { return this.classList.contains('board-canvas') ? px : 0; });
  sized('clientWidth', CANVAS.width);
  sized('clientHeight', CANVAS.height);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = this.classList.contains('board-canvas') ? CANVAS : this.classList.contains('board-legend') ? LEGEND : null;
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, ...box } as DOMRect;
  });
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
    rerunDelayMs: 1,
  });
  await store.refresh();
  render(() => <BoardWorkspace store={store} active={() => true} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Open the chat app sample' }));
  await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

/** The boxes (not the frames round them) that the legend is drawn over. */
function covered(): string[] {
  const t = document.querySelector<HTMLElement>('.board-nodes')!.style.transform;
  const [, tx, ty, k] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec(t)!.map(Number);
  return [...document.querySelectorAll<HTMLElement>('.node-card:not(.node-group)')]
    .filter((card) => {
      const slot = card.closest<HTMLElement>('.node-slot')!.style;
      const [x, y, w, h] = [slot.left, slot.top, slot.width, slot.height].map(parseFloat);
      const left = x * k + tx;
      const top = y * k + ty;
      return left < LEGEND.right && left + w * k > LEGEND.left && top < LEGEND.bottom && top + h * k > LEGEND.top;
    })
    .map((card) => card.dataset.nodeId!);
}

it("leaves no box under the legend in bird's-eye, after switching to it and after Fit", async () => {
  fireEvent.click(within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name: /Bird's-eye/ }));
  await waitFor(() => expect(document.querySelectorAll('.node-card:not(.node-group)').length).toBeGreaterThan(5));
  expect(covered()).toEqual([]);
  fireEvent.click(screen.getByTitle('Fit to view'));
  expect(covered()).toEqual([]);
});
