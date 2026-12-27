// Expanding a box in place in the levels view, end to end under jsdom: real
// PGlite, store and simulator, the DOM-overlay renderer; only Go is faked.
// jsdom has no layout, so the canvas measures 0×0 and the camera stays at
// 1:1 from the canvas's corner: a client point is a world point.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { BoardElement } from '../../types';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';
import { boardKeydown } from './keyboard';

let db: BoardDb;
let store: BoardStore;
// Whether the board is the app's open tab.
let setActive: (v: boolean) => void;

// Every box 200×96.
//
//   web (0,0)   shop (300,0)                idp (600,0)
//               ├─ api (0,0)  └─ ctrl (0,0)
//               └─ db (300,0)
const at = (id: string, x: number, y: number, parentId?: string): BoardElement =>
  ({ id, parentId, level: parentId ? 'container' : 'context', name: id.toUpperCase(), x, y });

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
  const [active, set] = createSignal(true);
  setActive = set;
  render(() => <BoardWorkspace store={store} active={active} />);
  await store.create('Expand');
  for (const e of [at('web', 0, 0), at('shop', 300, 0), at('idp', 600, 0), at('api', 0, 0, 'shop'), at('db', 300, 0, 'shop'), at('ctrl', 0, 0, 'api')]) {
    store.edit({ type: 'addElement', element: e });
  }
  store.edit({ type: 'addRelation', relation: { id: 'r', from: 'web', to: 'ctrl' } });
  store.setMode('view');
  store.setSelection(null);
  await waitFor(() => expect(card('shop')).not.toBeNull());
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
const head = (id: string) => card(id)!.querySelector<HTMLElement>('.group-head') ?? card(id)!;
const slot = (id: string) => {
  const el = card(id)!.closest<HTMLElement>('.node-slot')!;
  return { x: parseFloat(el.style.left), y: parseFloat(el.style.top) };
};
const ids = () => [...document.querySelectorAll<HTMLElement>('[data-node-id]')].map((n) => n.dataset.nodeId).sort();
const menu = () => screen.queryByRole('menu');
/** Right-clicks a box; true when the webview's own menu was not prevented. */
const rightClick = (id: string) => fireEvent.contextMenu(head(id), { button: 2, clientX: 350, clientY: 20 });
const pick = (label: string) => fireEvent.click(screen.getByRole('menuitem', { name: label }));
const expand = (id: string) => {
  rightClick(id);
  pick(store.expanded().has(id) ? 'Collapse' : 'Expand');
};
const stored = (id: string) => {
  const e = store.board()!.elements.find((x) => x.id === id)!;
  return { x: e.x, y: e.y };
};
/** Lays the canvas out at w×h and every other element (the menu) at 120×30. */
const layout = (w: number, h: number) =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const r = this.classList.contains('board-canvas') ? { left: 0, top: 0, width: w, height: h } : { left: 0, top: 0, width: 120, height: 30 };
    return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => r } as DOMRect;
  });
const menuAt = () => ({ x: parseFloat(menu()!.style.left), y: parseFloat(menu()!.style.top) });
const drag = (target: HTMLElement, dx: number, dy: number) => {
  fireEvent.pointerDown(target, { button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(window, { clientX: 100 + dx / 2, clientY: 100 + dy / 2 });
  fireEvent.pointerMove(window, { clientX: 100 + dx, clientY: 100 + dy });
  fireEvent.pointerUp(window, { clientX: 100 + dx, clientY: 100 + dy });
};

describe('the right-click menu', () => {
  const cases: { name: string; id: string; items: string[] }[] = [
    { name: 'a box with something inside offers to expand it', id: 'shop', items: ['Expand', 'New version', 'Duplicate'] },
    { name: 'a box with nothing inside offers a new version and a copy', id: 'web', items: ['New version', 'Duplicate'] },
  ];
  it.each(cases)('$name', ({ id, items }) => {
    expect(rightClick(id)).toBe(false);
    expect(screen.getAllByRole('menuitem').map((b) => b.textContent)).toEqual(items);
  });

  it('a neighbour drawn faded keeps the webview’s own menu', () => {
    store.drill('shop');
    expect(rightClick('web')).toBe(true);
    expect(menu()).toBeNull();
  });

  // WebKit can hand macOS's Control-click over as a click with ctrlKey.
  it.each(['shop', 'web'])('a Control-click on %s opens the menu, not the box', (id) => {
    fireEvent.click(head(id), { button: 0, ctrlKey: true, clientX: 350, clientY: 20 });
    expect(menu()).not.toBeNull();
    expect(store.focus()).toBeNull();
    expect(store.selection()).toBeNull();
  });

  it('Escape closes the menu and does not leave the level', () => {
    store.drill('shop');
    rightClick('api');
    expect(menu()).not.toBeNull();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.addEventListener('keydown', (e) => boardKeydown(store, e));
    window.dispatchEvent(esc);
    expect(menu()).toBeNull();
    expect(store.focus()).toBe('shop');
  });

  it.each(['modal-overlay', 'spotlight-overlay'])('leaves the Escape to a %s drawn over it, and closes', (over) => {
    rightClick('shop');
    const front = document.body.appendChild(document.createElement('div'));
    if (over === 'spotlight-overlay') front.id = over;
    else front.className = over;
    onTestFinished(() => front.remove());
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(esc);
    document.removeEventListener('keydown', reached);
    expect(menu()).toBeNull();
    expect(reached).toHaveBeenCalledTimes(1);
    expect(esc.defaultPrevented).toBe(false);
  });

  it('closes when the app leaves the board tab, and leaves the next Escape alone', () => {
    rightClick('shop');
    expect(menu()).not.toBeNull();
    setActive(false);
    expect(menu()).toBeNull();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(false);
  });

  const edges: { name: string; client: { x: number; y: number }; want: { x: number; y: number } }[] = [
    { name: 'opens at the pointer when it fits', client: { x: 350, y: 20 }, want: { x: 350, y: 20 } },
    { name: 'moves in from the right edge', client: { x: 790, y: 20 }, want: { x: 680, y: 20 } },
    { name: 'moves up from the bottom edge', client: { x: 350, y: 290 }, want: { x: 350, y: 270 } },
  ];
  it.each(edges)('stays inside the canvas: $name', ({ client, want }) => {
    layout(800, 300);
    fireEvent.contextMenu(head('shop'), { button: 2, clientX: client.x, clientY: client.y });
    expect(menuAt()).toEqual(want);
  });

  it('a press elsewhere closes it', () => {
    rightClick('shop');
    fireEvent.pointerDown(document.body);
    expect(menu()).toBeNull();
  });

  it("is not offered in bird's-eye", () => {
    store.setView('birdseye');
    expect(rightClick('shop')).toBe(true);
    expect(menu()).toBeNull();
  });
});

describe('expanding a box in place', () => {
  it('shows its children in a frame and pushes the neighbours beyond it aside, on screen only', () => {
    expand('shop');
    expect(ids()).toEqual(['api', 'db', 'idp', 'shop', 'web']);
    expect(card('shop')!.classList.contains('node-group')).toBe(true);
    expect(slot('web')).toEqual({ x: 0, y: 0 });
    expect(slot('api')).toEqual({ x: 320, y: 54 });
    expect(slot('db')).toEqual({ x: 620, y: 54 });
    expect(slot('idp')).toEqual({ x: 940, y: 0 });
    expect(stored('idp')).toEqual({ x: 600, y: 0 });
    expect(store.board()!.elements.some((e) => 'expanded' in e)).toBe(false);
  });

  it('a child can be expanded too, and collapsing the outer box keeps it for next time', () => {
    expand('shop');
    expand('api');
    expect(ids()).toContain('ctrl');
    // The arrow goes to the box it really ends at.
    expect(document.querySelectorAll('[data-node-id="ctrl"]')).toHaveLength(1);
    expand('shop');
    expect(ids()).toEqual(['idp', 'shop', 'web']);
    expand('shop');
    expect(ids()).toContain('ctrl');
  });

  it('a click on the frame’s strip selects it instead of opening it', () => {
    expand('shop');
    fireEvent.click(head('shop'));
    expect(store.focus()).toBeNull();
    expect(store.selection()).toEqual({ kind: 'element', id: 'shop' });
  });

  it('is forgotten when another board opens', async () => {
    expand('shop');
    await store.create('Other');
    expect(store.expanded().size).toBe(0);
  });
});

describe('editing with a box expanded', () => {
  // Before: api drawn at (320,54), db (620,54), idp (940,0), shop (300,0).
  const drags: { name: string; id: string; want: { x: number; y: number }; drawn: { x: number; y: number } }[] = [
    { name: 'a child moves on its own level', id: 'db', want: { x: 350, y: 20 }, drawn: { x: 670, y: 74 } },
    { name: 'the leftmost, topmost child moves on screen too', id: 'api', want: { x: 50, y: 20 }, drawn: { x: 370, y: 74 } },
    { name: 'a pushed neighbour stores its real position', id: 'idp', want: { x: 650, y: 20 }, drawn: { x: 990, y: 20 } },
    { name: 'the expanded box moves by its strip', id: 'shop', want: { x: 350, y: 20 }, drawn: { x: 350, y: 20 } },
  ];
  it.each(drags)('$name', ({ id, want, drawn }) => {
    expand('shop');
    store.setMode('edit');
    drag(head(id), 50, 20);
    expect(stored(id)).toEqual(want);
    expect(slot(id)).toEqual(drawn);
    store.undo();
    expect(stored(id)).not.toEqual(want);
  });

  it('a component dropped inside the frame goes on that level, where it was dropped', () => {
    expand('shop');
    store.setMode('edit');
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => document.querySelector('.board-surface') });
    layout(4000, 3000);
    try {
      const id = store.placeAt('generic.redis', { clientX: 700, clientY: 140 });
      const el = store.board()!.elements.find((e) => e.id === id)!;
      // (700,140) is (380,86) on shop's level; the new card is centred on it.
      expect({ parentId: el.parentId, x: el.x, y: el.y }).toEqual({ parentId: 'shop', x: 280, y: 38 });
      expect(slot(id!)).toEqual({ x: 600, y: 92 });
    } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
  });
});

describe('dropping beside an open box', () => {
  // shop open: x from 500 is pushed right by 340, y from 96 down by 74.
  const cases: { name: string; client: { x: number; y: number }; want: { x: number; y: number }; drawn: { x: number; y: number } }[] = [
    { name: 'past the push: centred on the pointer', client: { x: 1100, y: 300 }, want: { x: 660, y: 178 }, drawn: { x: 1000, y: 252 } },
    { name: 'pointer past an edge its top-left is not: centred on the pointer', client: { x: 250, y: 300 }, want: { x: 150, y: 178 }, drawn: { x: 150, y: 252 } },
    { name: 'top-left in the gap: beside the frame, never pushed off', client: { x: 800, y: 300 }, want: { x: 500, y: 178 }, drawn: { x: 840, y: 252 } },
  ];
  it.each(cases)('$name', ({ client, want, drawn }) => {
    expand('shop');
    store.setMode('edit');
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => document.querySelector('.board-surface') });
    layout(4000, 3000);
    try {
      const id = store.placeAt('generic.redis', { clientX: client.x, clientY: client.y });
      const el = store.board()!.elements.find((e) => e.id === id)!;
      expect({ parentId: el.parentId, x: el.x, y: el.y }).toEqual({ parentId: undefined, ...want });
      expect(slot(el.id)).toEqual(drawn);
    } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
  });
});

describe('the arrow inspector with a box expanded', () => {
  it('lists only the relations the selected arrow draws', async () => {
    store.edit({ type: 'addRelation', relation: { id: 'r2', from: 'db', to: 'ctrl' } });
    store.edit({ type: 'addRelation', relation: { id: 'r3', from: 'db', to: 'api' } });
    store.drill('shop');
    store.setSelection({ kind: 'relation', id: 'r2' });
    const text = () => document.querySelector('.inspector-body')?.textContent ?? '';
    // With api closed, db→ctrl and db→api are one line into api.
    await waitFor(() => expect(text()).toContain('This line also stands for: r3'));
    expand('api');
    store.setSelection({ kind: 'relation', id: 'r2' });
    expect(text()).not.toContain('also stands for');
    expect(text()).not.toContain('stands for several connections');
  });
});
