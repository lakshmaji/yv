// The bird's-eye view end to end under jsdom: real PGlite, store and
// simulator, the DOM-overlay renderer; only Go is faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';
import { boardKeydown } from './keyboard';

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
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

const viewButton = (name: RegExp) => within(screen.getByRole('group', { name: 'View' })).getByRole('button', { name });
const birdseye = () => fireEvent.click(viewButton(/Bird's-eye/));
const nodeIds = () => [...document.querySelectorAll<HTMLElement>('[data-node-id]')].map((n) => n.dataset.nodeId!);
const frameOf = (id: string) => document.querySelector<HTMLElement>(`.node-group[data-node-id="${id}"]`);
const head = (id: string) => frameOf(id)!.querySelector<HTMLElement>('.group-head')!;
const leaf = (id: string) => document.querySelector<HTMLElement>(`.node-card:not(.node-group)[data-node-id="${id}"]`);

describe("switching to bird's-eye", () => {
  it('shows every element of the board at once, down to code', async () => {
    birdseye();
    await waitFor(() => expect(nodeIds().sort()).toEqual(store.board()!.elements.map((e) => e.id).sort()));
    expect(leaf('checkout-handler')).not.toBeNull(); // the deepest leaf in the sample
    expect(viewButton(/Bird's-eye/).getAttribute('aria-pressed')).toBe('true');
  });

  it('draws each group as a frame whose border depth matches its nesting', () => {
    birdseye();
    const h = store.hierarchy();
    const depthOf = (id: string): number => {
      const p = h.byId.get(id)!.parentId;
      return p ? depthOf(p) + 1 : 0;
    };
    const frames = [...document.querySelectorAll<HTMLElement>('.node-group')];
    expect(frames.length).toBeGreaterThan(0);
    for (const f of frames) expect(Number(f.dataset.depth)).toBe(Math.min(depthOf(f.dataset.nodeId!), 5));
    // Every group is a frame, and no leaf is.
    const groups = [...h.byId.keys()].filter((id) => h.children.get(id)?.length).sort();
    expect(frames.map((f) => f.dataset.nodeId).sort()).toEqual(groups);
    // Three levels of nesting in the sample, so at least three border styles.
    expect(new Set(frames.map((f) => f.dataset.depth)).size).toBeGreaterThanOrEqual(3);
  });

  it('parents come before children in the DOM, so children are drawn on top', () => {
    birdseye();
    const ids = nodeIds();
    for (const e of store.board()!.elements.filter((x) => x.parentId)) {
      expect(ids.indexOf(e.parentId!), `${e.parentId} before ${e.id}`).toBeLessThan(ids.indexOf(e.id));
    }
  });

  it('says where you are in the breadcrumbs, and the board crumb goes back', () => {
    birdseye();
    expect(document.querySelector('.crumbs .current')?.textContent).toBe("Bird's-eye");
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Level' })).getByRole('button', { name: store.board()!.name }));
    expect(store.view()).toBe('levels');
  });
});

describe("in bird's-eye", () => {
  it('a click selects, it never opens', () => {
    birdseye();
    fireEvent.click(head('shop'));
    expect(store.selection()).toEqual({ kind: 'element', id: 'shop' });
    expect(store.view()).toBe('birdseye');
    fireEvent.click(leaf('checkout-handler')!);
    expect(store.selection()).toEqual({ kind: 'element', id: 'checkout-handler' });
  });

  const opens: { name: string; target: () => HTMLElement; focus: string; selection: unknown }[] = [
    { name: 'double-clicking a group opens levels inside it', target: () => head('eks'), focus: 'eks', selection: null },
    { name: 'double-clicking a leaf opens its level with it selected', target: () => leaf('checkout-handler')!, focus: 'orders', selection: { kind: 'element', id: 'checkout-handler' } },
  ];
  it.each(opens)('$name', ({ target, focus, selection }) => {
    birdseye();
    fireEvent.dblClick(target());
    expect(store.view()).toBe('levels');
    expect(store.focus()).toBe(focus);
    expect(store.selection()).toEqual(selection);
  });

  it('connects and removes nothing: no connection ports, Delete does nothing', () => {
    store.setMode('edit');
    birdseye();
    expect(document.querySelector('.node-port')).toBeNull();
    const before = store.board()!.elements.length;
    fireEvent.click(leaf('checkout-handler')!);
    fireEvent.keyDown(document, { key: 'Delete' });
    expect(store.board()!.elements.length).toBe(before);
  });

  it('Escape goes back to levels, where the level was', () => {
    fireEvent.click(document.querySelector<HTMLElement>('[data-node-id="shop"]')!);
    expect(store.focus()).toBe('shop');
    birdseye();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.view()).toBe('levels');
    expect(store.focus()).toBe('shop');
  });

  const keys: { name: string; key: KeyboardEventInit; edit?: boolean; handled: boolean; view: string; unselected?: boolean }[] = [
    { name: 'Escape returns to levels', key: { key: 'Escape' }, handled: true, view: 'levels' },
    { name: 'Escape with nothing selected returns to levels', key: { key: 'Escape' }, unselected: true, handled: true, view: 'levels' },
    { name: 'Delete in edit mode is refused', key: { key: 'Delete' }, edit: true, handled: false, view: 'birdseye' },
    { name: 'Backspace in edit mode is refused', key: { key: 'Backspace' }, edit: true, handled: false, view: 'birdseye' },
    { name: 'undo still works', key: { key: 'z', metaKey: true }, handled: true, view: 'birdseye' },
  ];
  it.each(keys)('key: $name', ({ key, edit, handled, view, unselected }) => {
    if (edit) store.setMode('edit');
    birdseye();
    if (!unselected) fireEvent.click(leaf('checkout-handler')!);
    expect(boardKeydown(store, new KeyboardEvent('keydown', key))).toBe(handled);
    expect(store.view()).toBe(view);
  });

  it('a replay keeps the packet on a visible box at every frame, with no level changes', async () => {
    store.setFollow(true);
    birdseye();
    const wf = store.board()!.workflows![0];
    await store.runWorkflow(wf.id);
    const frames = store.trace()!.frames.length;
    expect(frames).toBeGreaterThan(3);
    for (let i = 0; i < Math.min(frames, 25); i++) {
      store.replay({ type: 'jumpTo', index: i });
      expect(store.focus()).toBeNull();
      await waitFor(() => expect(document.querySelectorAll('.packet-here').length).toBe(1));
    }
  });
});

describe("rearranging in bird's-eye", () => {
  /** Where the overlay renderer put a box, in world units. */
  const slot = (id: string) => {
    const el = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!.closest<HTMLElement>('.node-slot')!;
    return { x: parseFloat(el.style.left), y: parseFloat(el.style.top) };
  };

  /** Drags an element by its pointer handle: a group by its strip, a leaf by its card. */
  const drag = (target: HTMLElement, dx: number, dy: number) => {
    fireEvent.pointerDown(target, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 100 + dx / 2, clientY: 100 + dy / 2 });
    fireEvent.pointerMove(window, { clientX: 100 + dx, clientY: 100 + dy });
    fireEvent.pointerUp(window, { clientX: 100 + dx, clientY: 100 + dy });
  };

  const drags: { name: string; id: string; handle: () => HTMLElement }[] = [
    { name: 'a leaf by its card', id: 'checkout-handler', handle: () => leaf('checkout-handler')! },
    { name: 'a group by its strip', id: 'eks', handle: () => head('eks') },
  ];
  it.each(drags)('in Edit mode, dragging $name stores where it went, and leaves its level position alone', ({ id, handle }) => {
    store.setMode('edit');
    birdseye();
    const el = () => store.board()!.elements.find((e) => e.id === id)!;
    const before = { x: el().x, y: el().y };
    const offset = store.hierarchy() && el().birdsEye;
    expect(offset).toBeUndefined();
    drag(handle(), 60, 30);
    expect(el().birdsEye).toBeDefined();
    expect({ x: el().x, y: el().y }).toEqual(before);
    // One drag, one undo.
    store.undo();
    expect(el().birdsEye).toBeUndefined();
  });

  it('in View mode, dragging pans instead and stores nothing', () => {
    birdseye();
    drag(leaf('checkout-handler')!, 60, 30);
    expect(store.board()!.elements.some((e) => e.birdsEye)).toBe(false);
  });

  it('a click after a drag does not count as a click', () => {
    store.setMode('edit');
    birdseye();
    store.setSelection(null);
    const card = leaf('checkout-handler')!;
    drag(card, 60, 30);
    fireEvent.click(card);
    expect(store.selection()).toBeNull();
  });

  // Layered levels re-centre a frame as it grows round the dragged box; the
  // box must still follow the pointer, and the whole drag is one undo.
  const layouts: { layout: 'grid' | 'layered-lr' | 'layered-tb' }[] = [{ layout: 'grid' }, { layout: 'layered-lr' }, { layout: 'layered-tb' }];
  it.each(layouts)('the dragged box is drawn where it was dropped, by the distance dragged ($layout)', ({ layout }) => {
    store.edit({ type: 'setLook', layout });
    store.setMode('edit');
    birdseye();
    const before = slot('checkout-handler');
    // The camera fits the board, so a screen drag is divided by its zoom.
    const k = Number(document.querySelector('.hud-zoom')!.textContent!.replace('%', '')) / 100;
    drag(leaf('checkout-handler')!, 120, 40);
    const after = slot('checkout-handler');
    expect(after.x - before.x).toBeCloseTo(120 / k, -1);
    expect(after.y - before.y).toBeCloseTo(40 / k, -1);
    store.undo();
    expect(store.board()!.elements.find((e) => e.id === 'checkout-handler')!.birdsEye).toBeUndefined();
  });

  // Up and left as freely as right and down: past the frame's top-left edge
  // (or, at the top level, the board's), the frame grows that way.
  const outward: { name: string; id: string; handle: () => HTMLElement }[] = [
    { name: 'a leaf past the top-left of its frame', id: 'checkout-handler', handle: () => leaf('checkout-handler')! },
    { name: 'a top-level frame above and left of the board', id: 'shop', handle: () => head('shop') },
  ];
  it.each(outward)('dragging $name follows the pointer and its frame grows round it', ({ id, handle }) => {
    store.setMode('edit');
    birdseye();
    const before = slot(id);
    const k = Number(document.querySelector('.hud-zoom')!.textContent!.replace('%', '')) / 100;
    drag(handle(), -3000 * k, -3000 * k);
    const after = slot(id);
    expect(after.x - before.x).toBeCloseTo(-3000, -1);
    expect(after.y - before.y).toBeCloseTo(-3000, -1);
    const el = store.board()!.elements.find((e) => e.id === id)!;
    expect(el.birdsEye!.x).toBeLessThan(0);
    expect(el.birdsEye!.y).toBeLessThan(0);
    // Every frame round it still holds it.
    for (let p = el.parentId; p; p = store.board()!.elements.find((e) => e.id === p)!.parentId) {
      const f = slot(p);
      expect(f.x, p).toBeLessThan(after.x);
      expect(f.y, p).toBeLessThan(after.y);
    }
  });

  // WebKit turns an unprevented press on a box's text into a text selection
  // or a native drag, which cancels the pointer events: the box never moves.
  const presses: { name: string; view: 'levels' | 'birdseye'; target: () => HTMLElement }[] = [
    { name: "a box in bird's-eye", view: 'birdseye', target: () => leaf('checkout-handler')! },
    { name: "a frame's head in bird's-eye", view: 'birdseye', target: () => head('eks') },
    { name: 'a box at a level', view: 'levels', target: () => document.querySelector<HTMLElement>('.node-card:not(.ghost)')! },
  ];
  it.each(presses)('pressing $name in Edit mode keeps the browser from selecting or dragging it natively', ({ view, target }) => {
    store.setMode('edit');
    if (view === 'birdseye') birdseye();
    const el = target();
    const notPrevented = fireEvent.pointerDown(el, { button: 0, clientX: 100, clientY: 100 });
    expect(notPrevented).toBe(false);
    fireEvent.pointerUp(window, { clientX: 100, clientY: 100 });
  });

  const natives: { name: string; event: 'dragstart' | 'selectstart'; target: () => Element }[] = [
    { name: 'a native drag of a box', event: 'dragstart', target: () => document.querySelector('.node-card:not(.ghost)')! },
    { name: 'a native drag of an icon', event: 'dragstart', target: () => document.querySelector('.board-canvas img') ?? document.querySelector('.node-card')! },
    { name: 'a native drag of the canvas', event: 'dragstart', target: () => document.querySelector('.board-surface')! },
    { name: 'a text selection on a box', event: 'selectstart', target: () => document.querySelector('.node-card .node-name')! },
  ];
  it.each(natives)('the board refuses $name, in either view', ({ event, target }) => {
    for (const view of ['levels', 'birdseye'] as const) {
      store.setView(view);
      // dispatchEvent returns false when the default was prevented.
      expect(target().dispatchEvent(new Event(event, { bubbles: true, cancelable: true }))).toBe(false);
    }
  });

  it('a text selection in an input on the board still starts', () => {
    const input = document.createElement('input');
    document.querySelector('.board-canvas')!.appendChild(input);
    expect(input.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }))).toBe(true);
    input.remove();
  });

  it('a cancelled drag stops following the pointer', () => {
    store.setMode('edit');
    birdseye();
    const card = leaf('checkout-handler')!;
    fireEvent.pointerDown(card, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 130 });
    const moved = store.board()!.elements.find((e) => e.id === 'checkout-handler')!.birdsEye;
    expect(moved).toBeDefined();
    fireEvent.pointerCancel(window, { clientX: 160, clientY: 130 });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 400 });
    expect(store.board()!.elements.find((e) => e.id === 'checkout-handler')!.birdsEye).toEqual(moved);
  });

  it('a cancelled drag sends no click, so the next real click still selects', () => {
    store.setMode('edit');
    birdseye();
    store.setSelection(null);
    const card = leaf('checkout-handler')!;
    fireEvent.pointerDown(card, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 160, clientY: 130 });
    fireEvent.pointerCancel(window, { clientX: 160, clientY: 130 });
    fireEvent.click(card);
    expect(store.selection()).toEqual({ kind: 'element', id: 'checkout-handler' });
  });

  it('Reset dragged boxes puts every box back, as one undo', () => {
    store.setMode('edit');
    birdseye();
    const before = slot('checkout-handler');
    drag(leaf('checkout-handler')!, 120, 40);
    drag(head('eks'), 50, 50);
    fireEvent.click(screen.getByRole('button', { name: 'Arrange ▾' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset dragged boxes' }));
    expect(store.board()!.elements.some((e) => e.birdsEye)).toBe(false);
    expect(slot('checkout-handler')).toEqual(before);
    store.undo();
    expect(store.board()!.elements.filter((e) => e.birdsEye).map((e) => e.id).sort()).toEqual(['checkout-handler', 'eks']);
  });
});
