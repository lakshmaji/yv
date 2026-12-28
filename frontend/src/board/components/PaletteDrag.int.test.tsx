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

// The canvas sits at (200, 50), large enough to hold the whole sample board
// (jsdom lays nothing out, so the camera stays put); everything else measures
// as nothing.
const CANVAS = { left: 200, top: 50, width: 4000, height: 3000 };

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
  // The click a browser sends when the release is back over the button
  // (a pointer's click counts presses in `detail`; a key's is 0).
  if (path.length === 0 || (x < 100 && y < 400)) fireEvent.click(el, { detail: 1 });
  return notPrevented;
}

describe('dragging from the palette', () => {
  const cases: { name: string; path: [number, number][]; added: number }[] = [
    { name: 'a drop on the canvas adds one', path: [[100, 300], [500, 300]], added: 1 },
    { name: 'a drop off the canvas adds none', path: [[100, 300], [150, 700]], added: 0 },
    { name: 'a drop below the canvas adds none', path: [[100, 300], [500, 3100]], added: 0 },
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

  // Enter or Space on a focused button is a click with no pointer behind it.
  const keyed: { name: string; path: [number, number][]; added: number }[] = [
    { name: 'after a drop on the canvas', path: [[100, 300], [500, 300]], added: 2 },
    { name: 'after a drag back onto the palette', path: [[90, 300], [30, 300]], added: 1 },
  ];
  it.each(keyed)('the keyboard still adds one $name', ({ path, added }) => {
    drag('Redis', path);
    fireEvent.click(item('Redis'), { detail: 0 });
    expect(redises()).toHaveLength(added);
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

});

// Each click used to add its box at the middle of the view, within 40px of
// the last, so three of them looked like one.
it('components added by click, one after another, do not cover each other', () => {
  for (const name of ['Redis', 'Redis', 'Redis']) fireEvent.click(item(name), { detail: 1 });
  const added = redises();
  expect(added).toHaveLength(3);
  const boxes = store.board()!.elements.filter((e) => (e.parentId ?? null) === null);
  for (const a of added) {
    for (const b of boxes) {
      if (a.id === b.id) continue;
      const apart = Math.abs((a.x ?? 0) - (b.x ?? 0)) >= 200 || Math.abs((a.y ?? 0) - (b.y ?? 0)) >= 96;
      expect(apart, `${a.id} covers ${b.id}`).toBe(true);
    }
  }
});

describe('what is under a drop', () => {
  // jsdom has no hit testing: the element "under the pointer" is the test's.
  let under: () => Element | null = () => null;
  beforeEach(() => {
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under() });
    store.setMode('edit');
    store.setSelection({ kind: 'element', id: 'customer' });
  });
  afterEach(() => {
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });

  const cases: { name: string; under: () => Element | null; added: number }[] = [
    { name: 'the empty canvas takes it', under: () => document.querySelector('.board-surface'), added: 1 },
    { name: 'a box on the canvas takes it', under: () => document.querySelector('.node-card:not(.ghost)'), added: 1 },
    { name: 'the box colours panel floating on the canvas refuses it', under: () => document.querySelector('.style-panel'), added: 0 },
    { name: 'the arrow-colour legend refuses it', under: () => document.querySelector('.board-legend'), added: 0 },
    { name: 'the zoom and Fit corner refuses it', under: () => document.querySelector('.board-hud'), added: 0 },
    { name: 'something laid over the canvas from outside refuses it', under: () => document.body, added: 0 },
  ];
  it.each(cases)('$name', ({ under: hit, added }) => {
    expect(hit()).not.toBeNull();
    under = hit;
    drag('Redis', [[100, 300], [500, 300]]);
    expect(redises()).toHaveLength(added);
  });
});

describe("dragging from the palette in bird's-eye", () => {
  // The world → screen mapping the overlay draws with, read back off the DOM.
  const camera = () => {
    const t = document.querySelector<HTMLElement>('.board-nodes')!.style.transform;
    const m = /translate\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+)\)/.exec(t);
    if (!m) throw new Error(`no camera in ${JSON.stringify(t)}`);
    const [tx, ty, k] = m.slice(1).map(Number);
    return { tx, ty, k };
  };
  const worldRect = (id: string) => {
    const slot = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!.closest<HTMLElement>('.node-slot')!;
    const n = (v: string) => parseFloat(v);
    return { x: n(slot.style.left), y: n(slot.style.top), w: n(slot.style.width), h: n(slot.style.height) };
  };
  /** The screen point for a world point. */
  const client = (x: number, y: number): [number, number] => {
    const c = camera();
    return [CANVAS.left + x * c.k + c.tx, CANVAS.top + y * c.k + c.ty];
  };
  const birdseye = () => {
    store.setView('birdseye');
    expect(document.querySelector('.node-slot')).not.toBeNull();
  };
  const added = (before: Set<string>) => store.board()!.elements.filter((e) => !before.has(e.id));

  type Case = { name: string; target: () => [number, number]; parentId: string | undefined };
  const cases: Case[] = [
    {
      name: 'a drop on a frame puts it inside that frame',
      target: () => {
        const r = worldRect('eks');
        return client(r.x + r.w - 30, r.y + r.h - 20);
      },
      parentId: 'eks',
    },
    {
      name: 'a drop on the board, clear of every frame, puts it on the top level',
      target: () => {
        const right = Math.max(...[...document.querySelectorAll<HTMLElement>('.node-slot')].map((s) => parseFloat(s.style.left) + parseFloat(s.style.width)));
        const top = Math.min(...[...document.querySelectorAll<HTMLElement>('.node-slot')].map((s) => parseFloat(s.style.top)));
        return client(right + 150, top + 50);
      },
      parentId: undefined,
    },
  ];
  it.each(cases)('$name', ({ target, parentId }) => {
    birdseye();
    const before = new Set(store.board()!.elements.map((e) => e.id));
    const [x, y] = target();
    expect(x).toBeGreaterThan(CANVAS.left);
    expect(x).toBeLessThan(CANVAS.left + CANVAS.width);
    drag('Redis', [[100, 300], [x, y]]);
    const [el] = added(before);
    expect(el).toBeDefined();
    expect(el.parentId).toBe(parentId);
    expect(el.birdsEye).toBeDefined();
    expect(store.view()).toBe('birdseye');
  });

  // A frame grows round its new child, and a layered level re-centres it.
  const layouts: { layout: 'grid' | 'layered-lr' | 'layered-tb' }[] = [{ layout: 'grid' }, { layout: 'layered-lr' }, { layout: 'layered-tb' }];
  it.each(layouts)('draws the box where it was dropped ($layout)', ({ layout }) => {
    store.edit({ type: 'setLook', layout });
    birdseye();
    const r = worldRect('eks');
    const at = { x: r.x + r.w - 30, y: r.y + r.h - 20 };
    const before = new Set(store.board()!.elements.map((e) => e.id));
    drag('Redis', [[100, 300], client(at.x, at.y)]);
    const [el] = added(before);
    // The frame grows round its new child, so read the box back from the scene.
    const box = worldRect(el.id);
    expect(box.x + 100).toBeCloseTo(at.x, 0);
    expect(box.y + 48).toBeCloseTo(at.y, 0);
  });

  it('the palette says where a drop goes, and its items are live', () => {
    birdseye();
    expect(screen.getByText(/Drop a component on a frame to put it inside/)).toBeTruthy();
    expect((item('Redis') as HTMLButtonElement).disabled).toBe(false);
  });
});
