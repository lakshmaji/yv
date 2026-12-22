// Dragging a component from the palette onto the canvas, end to end under
// jsdom. The drag is pointer events, not HTML5 drag-and-drop, because WebKit
// (the macOS and Linux app) never starts a native drag from a button.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

// The canvas sits at (200, 50), 800 × 600; everything else measures as nothing.
const CANVAS = { left: 200, top: 50, width: 800, height: 600 };

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const r = this.classList.contains('board-canvas') ? CANVAS : { left: 0, top: 0, width: 0, height: 0 };
    return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => r } as DOMRect;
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
  fireEvent.click(await screen.findByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const item = (name: string) =>
  within(document.querySelector<HTMLElement>('.palette')!).getByRole('button', { name });
const redises = () => store.board()!.elements.filter((e) => e.catalogId === 'generic.redis');
const ghost = () => document.querySelector('.palette-ghost');

/** Presses on a palette item, moves through `path`, and releases at its last point. */
function drag(name: string, path: [number, number][]) {
  const el = item(name);
  const notPrevented = fireEvent.pointerDown(el, { button: 0, clientX: 20, clientY: 300 });
  for (const [x, y] of path) fireEvent.pointerMove(window, { clientX: x, clientY: y });
  const [x, y] = path[path.length - 1] ?? [20, 300];
  fireEvent.pointerUp(window, { clientX: x, clientY: y });
  // The click a browser sends when the release is back over the button.
  if (path.length === 0 || (x < 100 && y < 400)) fireEvent.click(el);
  return notPrevented;
}

describe('dragging from the palette', () => {
  const cases: { name: string; path: [number, number][]; added: number }[] = [
    { name: 'a drop on the canvas adds one', path: [[100, 300], [500, 300]], added: 1 },
    { name: 'a drop off the canvas adds none', path: [[100, 300], [150, 700]], added: 0 },
    { name: 'a drag back onto the palette adds none, the click after it included', path: [[90, 300], [30, 300]], added: 0 },
    { name: 'a press without a move is a click, which adds one', path: [], added: 1 },
    { name: 'a jiggle under the threshold is still a click', path: [[22, 301]], added: 1 },
  ];
  it.each(cases)('$name', ({ path, added }) => {
    drag('Redis', path);
    expect(redises()).toHaveLength(added);
    expect(ghost()).toBeNull();
  });

  it('lands where it was dropped, and further along for a drop further along', () => {
    drag('Redis', [[100, 300], [400, 200]]);
    drag('Redis', [[100, 300], [600, 400]]);
    const [a, b] = redises().map((e) => ({ x: e.x ?? NaN, y: e.y ?? NaN }));
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    expect(dx).toBeGreaterThan(0);
    expect(dy).toBeGreaterThan(0);
    // The same 200 × 200 screen step, so the same world step on both axes.
    expect(dx).toBeCloseTo(dy, 5);
  });

  it('prevents the press, so WebKit starts no selection or native drag', () => {
    expect(drag('Redis', [])).toBe(false);
  });

  it('shows a ghost that follows the pointer until the release', () => {
    fireEvent.pointerDown(item('Redis'), { button: 0, clientX: 20, clientY: 300 });
    expect(ghost()).toBeNull();
    fireEvent.pointerMove(window, { clientX: 300, clientY: 250 });
    expect(ghost()?.textContent).toContain('Redis');
    expect((ghost() as HTMLElement).style.left).toBe('300px');
    fireEvent.pointerMove(window, { clientX: 320, clientY: 260 });
    expect((ghost() as HTMLElement).style.top).toBe('260px');
    fireEvent.pointerUp(window, { clientX: 320, clientY: 260 });
    expect(ghost()).toBeNull();
  });

  it('a cancelled drag adds nothing and drops the ghost', () => {
    fireEvent.pointerDown(item('Redis'), { button: 0, clientX: 20, clientY: 300 });
    fireEvent.pointerMove(window, { clientX: 500, clientY: 300 });
    fireEvent.pointerCancel(window);
    fireEvent.pointerUp(window, { clientX: 500, clientY: 300 });
    expect(redises()).toHaveLength(0);
    expect(ghost()).toBeNull();
  });

  it("adds nothing in bird's-eye, where the items are disabled", () => {
    store.setView('birdseye');
    expect((item('Redis') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.pointerDown(item('Redis'), { button: 0, clientX: 20, clientY: 300 });
    fireEvent.pointerMove(window, { clientX: 500, clientY: 300 });
    fireEvent.pointerUp(window, { clientX: 500, clientY: 300 });
    expect(redises()).toHaveLength(0);
  });
});
