// The canvas's tool strip, in Edit mode: Select and Line. With Line, a press
// on one box and a release on another draws a connection between them, in the levels view
// and in bird's-eye (where boxes have no connection dot), end to end under
// jsdom with the real store and PGlite.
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
// jsdom lays nothing out, so "what is under the pointer" is whatever the test says.
let under: Element | null = null;

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  under = null;
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under });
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
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

const tools = () => screen.getByRole('toolbar', { name: 'Tools' });
const tool = (name: 'Line') => within(tools()).getByRole('button', { name });
/** A box's own element: a leaf's card, or a frame's name strip in bird's-eye. */
const box = (id: string) =>
  document.querySelector<HTMLElement>(`.node-group[data-node-id="${id}"] .group-head`) ??
  document.querySelector<HTMLElement>(`.node-card[data-node-id="${id}"]`)!;
const relationsBetween = (from: string, to: string) => store.board()!.relations.filter((r) => r.from === from && r.to === to);

/** Presses on `from`, moves, and releases over `to` (or over nothing). */
function drawArrow(from: string, to: string | null) {
  const start = box(from);
  const notPrevented = fireEvent.pointerDown(start, { button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(window, { clientX: 200, clientY: 150 });
  under = to ? box(to) : document.querySelector('.board-surface');
  fireEvent.pointerUp(window, { clientX: 300, clientY: 200 });
  return notPrevented;
}

describe('the tool strip', () => {
  const modes: { mode: 'view' | 'edit'; shown: boolean }[] = [
    { mode: 'view', shown: false },
    { mode: 'edit', shown: true },
  ];
  it.each(modes)('in $mode mode is shown=$shown, in either view', ({ mode, shown }) => {
    for (const view of ['levels', 'birdseye'] as const) {
      store.setView(view);
      store.setMode(mode);
      expect(!!screen.queryByRole('toolbar', { name: 'Tools' })).toBe(shown);
    }
  });

  it('holds only Line: selecting is what a press does without it', () => {
    store.setMode('edit');
    expect(within(tools()).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Line']);
    expect(tool('Line').title).toMatch(/^Line \(L\)/);
  });
});

describe('the line tool', () => {
  beforeEach(() => store.setMode('edit'));
  const cases: { name: string; birdseye: boolean; focus?: string; from: string; to: string }[] = [
    { name: 'joins two boxes at a level', birdseye: false, from: 'customer', to: 'email' },
    { name: 'joins two boxes deeper in', birdseye: false, focus: 'shop', from: 'cognito', to: 'sqs' },
    { name: "joins two leaves in bird's-eye, levels apart", birdseye: true, from: 'checkout-handler', to: 'waf' },
    { name: "joins a leaf to a frame in bird's-eye, by its name strip", birdseye: true, from: 'customer', to: 'eks' },
  ];
  it.each(cases)('$name, then puts itself down with the new arrow selected', ({ birdseye, focus, from, to }) => {
    if (focus) store.drill(focus);
    if (birdseye) store.setView('birdseye');
    fireEvent.click(tool('Line'));
    expect(store.mode()).toBe('edit');
    expect(tool('Line').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/drag to another to connect them/)).toBeTruthy();
    const before = store.board()!.elements.find((e) => e.id === from)!;
    // The press is prevented, as every drag on the board is (WebKit).
    expect(drawArrow(from, to)).toBe(false);
    const [r] = relationsBetween(from, to);
    expect(r).toBeDefined();
    expect(store.selection()).toEqual({ kind: 'relation', id: r.id });
    expect(store.tool()).toBe('select');
    expect(screen.queryByText(/drag to another to connect them/)).toBeNull();
    // Drawing an arrow is not moving the box it starts from.
    expect(store.board()!.elements.find((e) => e.id === from)).toEqual(before);
  });

  const misses: { name: string; to: string | null }[] = [
    { name: 'released on the box it started from', to: 'customer' },
    { name: 'released on empty canvas', to: null },
  ];
  it.each(misses)('draws nothing when $name, and still puts itself down', ({ to }) => {
    const n = store.board()!.relations.length;
    fireEvent.click(tool('Line'));
    drawArrow('customer', to);
    expect(store.board()!.relations).toHaveLength(n);
    expect(store.tool()).toBe('select');
  });

  it('without Line, the same press moves the box and draws nothing', () => {
    const n = store.board()!.relations.length;
    const x = store.board()!.elements.find((e) => e.id === 'customer')!.x;
    drawArrow('customer', 'email');
    expect(store.board()!.relations).toHaveLength(n);
    expect(store.board()!.elements.find((e) => e.id === 'customer')!.x).not.toBe(x);
  });

  it('is undone in one step', () => {
    const n = store.board()!.relations.length;
    fireEvent.click(tool('Line'));
    drawArrow('customer', 'email');
    store.undo();
    expect(store.board()!.relations).toHaveLength(n);
  });

  const putDown: { name: string; act: () => void }[] = [
    { name: 'Escape', act: () => expect(boardKeydown(store, new KeyboardEvent('keydown', { key: 'Escape' }))).toBe(true) },
    { name: 'V', act: () => expect(boardKeydown(store, new KeyboardEvent('keydown', { key: 'v' }))).toBe(true) },
    { name: 'a second click on Line', act: () => fireEvent.click(tool('Line')) },
    { name: 'switching to View mode', act: () => store.setMode('view') },
  ];
  it.each(putDown)('$name puts it down without leaving the level', ({ act }) => {
    store.drill('shop');
    fireEvent.click(tool('Line'));
    act();
    expect(store.tool()).toBe('select');
    expect(store.focus()).toBe('shop');
  });

  // A press, then Escape, then the release over another box: the hint says
  // "Esc to cancel", so nothing is drawn, and Escape does nothing else.
  const starts: { name: string; press: () => HTMLElement }[] = [
    { name: 'with the line tool', press: () => { fireEvent.click(tool('Line')); return box('cognito'); } },
    { name: "from a box's connection dot", press: () => box('cognito').querySelector<HTMLElement>('.node-port')! },
  ];
  it.each(starts)('Escape mid-drag cancels the arrow being drawn $name', ({ press }) => {
    store.drill('shop');
    const n = store.board()!.relations.length;
    fireEvent.pointerDown(press(), { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(window, { clientX: 200, clientY: 150 });
    expect(fireEvent.keyDown(document, { key: 'Escape' })).toBe(false);
    under = box('sqs');
    fireEvent.pointerUp(window, { clientX: 300, clientY: 200 });
    expect(store.board()!.relations).toHaveLength(n);
    expect(store.tool()).toBe('select');
    expect(store.focus()).toBe('shop');
    // The gesture is over: a later Escape is the board's again.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.focus()).toBeNull();
  });

  it('a cancelled pointer draws nothing', () => {
    const n = store.board()!.relations.length;
    fireEvent.click(tool('Line'));
    fireEvent.pointerDown(box('customer'), { button: 0, clientX: 100, clientY: 100 });
    under = box('email');
    fireEvent.pointerCancel(window, { clientX: 300, clientY: 200 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 200 });
    expect(store.board()!.relations).toHaveLength(n);
    expect(store.tool()).toBe('select');
  });

  it('L picks it up, from View mode too, and the strip appears', () => {
    store.setMode('view');
    expect(screen.queryByRole('toolbar', { name: 'Tools' })).toBeNull();
    expect(store.mode()).toBe('view');
    expect(boardKeydown(store, new KeyboardEvent('keydown', { key: 'l' }))).toBe(true);
    expect(store.tool()).toBe('line');
    expect(store.mode()).toBe('edit');
    expect(tools()).toBeTruthy();
  });

  it('shows a crosshair over the boxes while it is held', () => {
    const canvas = document.querySelector('.board-canvas')!;
    expect(canvas.classList.contains('tool-line')).toBe(false);
    fireEvent.click(tool('Line'));
    expect(canvas.classList.contains('tool-line')).toBe(true);
  });
});
