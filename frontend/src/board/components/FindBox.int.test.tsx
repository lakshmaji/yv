// Finding a component on the board: ⌘F or the toolbar, then the view goes to
// the box. Real PGlite, store and app keys under jsdom.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

// The app's keys reach Go through wails.ts, which reads this as it loads.
vi.hoisted(() => {
  const w = window as unknown as { go: unknown; runtime: unknown };
  w.go = { main: { App: new Proxy({}, { get: () => async () => '' }) } };
  w.runtime = new Proxy({}, { get: () => () => () => {} });
});

import { appKeydown } from '../../lib/appKeys';
import { appMode, setAppMode, setSpotlightOpen, spotlightOpen } from '../../store';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

const CANVAS = { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 };
// The canvas of a 900×600 window.
const NARROW = { left: 0, top: 0, right: 380, bottom: 418, width: 380, height: 418 };
// The Style panel, which opens over the top-left once a box is selected, as big as WebKit draws it.
const STYLE_PANEL = { left: 12, top: 12, right: 274, bottom: 152, width: 262, height: 140 };

let canvas = CANVAS;
let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // jsdom lays nothing out: give the canvas a size, so the camera has a view.
  canvas = CANVAS;
  const sized = (dim: 'clientWidth' | 'clientHeight', side: 'width' | 'height') => vi.spyOn(HTMLElement.prototype, dim, 'get')
    .mockImplementation(function (this: HTMLElement) { return this.classList.contains('board-canvas') ? canvas[side] : 0; });
  sized('clientWidth', 'width');
  sized('clientHeight', 'height');
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = this.classList.contains('board-canvas') ? canvas : this.classList.contains('style-panel') ? STYLE_PANEL : null;
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, ...box } as DOMRect;
  });
  setAppMode('board');
  setSpotlightOpen(false);
  document.addEventListener('keydown', appKeydown);
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
  });
  await store.refresh();
  render(() => <BoardWorkspace store={store} active={() => appMode() === 'board'} />);
});
afterEach(async () => {
  cleanup();
  document.removeEventListener('keydown', appKeydown);
  setAppMode('commands');
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

async function openSample() {
  fireEvent.click(await screen.findByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
}

const press = (key: string, target: Element | Document = document.body) => fireEvent.keyDown(target, { key, metaKey: true });
const dialog = () => screen.queryByRole('dialog', { name: 'Find a component' });
const box = () => screen.getByRole('combobox', { name: 'Find a component' });
const type = (text: string) => fireEvent.input(box(), { target: { value: text } });
const names = () => within(dialog()!).getAllByRole('option').map((o) => o.querySelector('.spotlight-row-label')?.textContent);
/** Where the box named is drawn on screen, or undefined when it is not drawn. */
function onScreen(name: string) {
  const card = [...document.querySelectorAll<HTMLElement>('.node-card')].find((n) => n.querySelector('.node-name')?.textContent === name);
  if (!card) return undefined;
  const slot = card.closest<HTMLElement>('.node-slot')!.style;
  const t = document.querySelector<HTMLElement>('.board-nodes')!.style.transform;
  const [, tx, ty, k] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec(t)!.map(Number);
  return { x: (parseFloat(slot.left) + parseFloat(slot.width) / 2) * k + tx, y: (parseFloat(slot.top) + parseFloat(slot.height) / 2) * k + ty };
}

describe('finding a component', () => {
  it('⌘F lists a box of any level, and Enter goes to it', async () => {
    await openSample();
    press('f');
    expect(dialog()).toBeTruthy();
    expect(spotlightOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(box()));

    type('orderrepo');
    expect(names()).toEqual(['OrderRepository']);
    expect(within(dialog()!).getByTitle('Shop Platform › EKS cluster › Orders service')).toBeTruthy();
    fireEvent.keyDown(box(), { key: 'Enter' });

    expect(dialog()).toBeNull();
    expect(store.focus()).toBe('orders');
    expect(store.selection()).toEqual({ kind: 'element', id: 'order-repo' });
    expect(onScreen('OrderRepository')).toBeTruthy();
  });

  it('moves the view to a box already on the level, out of sight', async () => {
    await openSample();
    fireEvent.wheel(document.querySelector('.board-canvas')!, { deltaY: -800, clientX: 0, clientY: 0 });
    const name = store.board()!.elements.filter((e) => !e.parentId).at(-1)!.name;
    const before = onScreen(name)!;
    expect(before.x > CANVAS.width || before.y > CANVAS.height).toBe(true);

    press('f');
    type(name);
    fireEvent.click(within(dialog()!).getAllByRole('option')[0]);

    expect(store.focus()).toBeNull();
    expect(onScreen(name)!.x).toBeCloseTo(CANVAS.width / 2);
    expect(onScreen(name)!.y).toBeCloseTo(CANVAS.height / 2);
  });

  it('moves a box out from under the Style panel', async () => {
    canvas = NARROW;
    await openSample();
    press('f');
    type('orders service');
    fireEvent.keyDown(box(), { key: 'Enter' });

    expect(store.focus()).toBe('eks');
    expect(document.querySelector('.style-panel')).toBeTruthy();
    expect(onScreen('Orders service')!.x).toBeCloseTo(NARROW.width / 2);
    expect(onScreen('Orders service')!.y).toBeCloseTo(NARROW.height / 2);
  });

  it('opens from the toolbar, and Escape leaves everything where it was', async () => {
    await openSample();
    store.drill('shop');
    fireEvent.click(screen.getByRole('button', { name: 'Find a component' }));
    type('no such thing');
    expect(within(dialog()!).getByText('No component matches “no such thing”')).toBeTruthy();
    fireEvent.keyDown(box(), { key: 'Escape' });

    expect(dialog()).toBeNull();
    // The board's own Escape, which goes up a level, did not also run.
    expect(store.focus()).toBe('shop');
    expect(store.selection()).toBeNull();
  });

  // Its keys were heard on the input alone: a click on the hints left the box
  // open with no key that did anything.
  it('keeps its keys after a click inside it, and Escape wherever the focus is', async () => {
    await openSample();
    store.drill('shop');
    press('f');
    await waitFor(() => expect(document.activeElement).toBe(box()));
    (box() as HTMLElement).blur();
    fireEvent.click(within(dialog()!).getByText('close'));
    expect(document.activeElement).toBe(box());

    (box() as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(dialog()).toBeNull();
    expect(store.focus()).toBe('shop');
  });

  it('leaves Escape to a dialog that has taken the focus, or to an input method', async () => {
    await openSample();
    press('f');
    fireEvent.keyDown(box(), { key: 'Escape', isComposing: true });
    expect(dialog()).toBeTruthy();

    const over = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => over.remove());
    over.className = 'modal-overlay';
    const button = over.appendChild(document.createElement('button'));
    button.focus();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(dialog()).toBeTruthy();
  });

  // A device's prompt arrives over the find box and answers its own Escape.
  it('leaves Escape to a dialog drawn over it, wherever the focus is', async () => {
    await openSample();
    press('f');
    const over = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => over.remove());
    over.className = 'modal-overlay';
    (box() as HTMLElement).blur();
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
    expect(dialog()).toBeTruthy();
  });

  // Hidden with the board it loses the focus, and would be back without it.
  it('is closed by leaving the board', async () => {
    await openSample();
    press('f');
    press('1', box());
    press('2');
    expect(dialog()).toBeNull();
  });

  const elsewhere: { name: string; board: boolean; key: string }[] = [
    { name: '⌘F with no board open', board: false, key: 'f' },
    { name: '⌘K on a board', board: true, key: 'k' },
  ];
  it.each(elsewhere)('$name still searches the commands', async ({ board, key }) => {
    if (board) await openSample();
    else await screen.findByText('Open the AWS sample');
    press(key);
    expect(spotlightOpen()).toBe(true);
    expect(dialog()).toBeNull();
  });
});
