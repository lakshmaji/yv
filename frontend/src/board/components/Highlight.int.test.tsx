// Selecting an arrow or a box brings it and what it connects forward and
// fades the rest, end to end under jsdom with the real store and PGlite.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EdgeStyle } from '../../types';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { buildBirdsEyeScene, buildScene } from '../render/scene';
import { pointAlong } from '../render/route';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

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

/** The camera, read back from the node layer's transform. */
function camera() {
  const t = document.querySelector<HTMLElement>('.board-nodes')!.style.transform;
  const [, tx, ty, k] = /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/.exec(t)!.map(Number);
  return { tx, ty, k };
}

/** Clicks the canvas background at the middle of the arrow standing for relationId. */
function clickArrow(relationId: string) {
  const b = store.board()!;
  const sc = store.view() === 'birdseye' ? buildBirdsEyeScene(b, store.hierarchy()) : buildScene(b, store.hierarchy(), store.focus());
  const e = sc.edges.find((x) => x.relationIds.includes(relationId))!;
  const mid = pointAlong(e.points, 0.5);
  const c = camera();
  const at = { clientX: mid.x * c.k + c.tx, clientY: mid.y * c.k + c.ty };
  const surface = document.querySelector<HTMLElement>('.board-surface')!;
  fireEvent.pointerDown(surface, { button: 0, ...at });
  fireEvent.pointerUp(window, at);
  return e;
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
const dimmed = () => [...document.querySelectorAll<HTMLElement>('.node-card.dim')].map((n) => n.dataset.nodeId!).sort();
const linked = () => [...document.querySelectorAll<HTMLElement>('.node-card.linked')].map((n) => n.dataset.nodeId!).sort();

describe('clicking an arrow', () => {
  const styles: (EdgeStyle | undefined)[] = [undefined, 'orthogonal', 'curved'];
  it.each(styles)('selects it and lights its two boxes (%s arrows)', (edgeStyle) => {
    store.edit({ type: 'setLook', edgeStyle });
    const e = clickArrow('r-customer-dns');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
    expect(linked()).toEqual([e.from, e.to].sort());
    const all = [...document.querySelectorAll<HTMLElement>('[data-node-id]')].map((n) => n.dataset.nodeId!);
    expect(dimmed()).toEqual(all.filter((id) => id !== e.from && id !== e.to).sort());
    // The inspector opens on it.
    expect(screen.getByLabelText('Arrow colour')).toBeTruthy();
  });

  it("works in bird's-eye, down to arrows between leaves", () => {
    store.setView('birdseye');
    clickArrow('r-repo-rds');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-repo-rds' });
    const r = store.board()!.relations.find((x) => x.id === 'r-repo-rds')!;
    expect(linked()).toEqual([r.from, r.to].sort());
    // Frames stay as they are.
    expect(document.querySelectorAll('.node-group.dim').length).toBe(0);
  });

  it('a click on empty background clears it', () => {
    clickArrow('r-customer-dns');
    const surface = document.querySelector<HTMLElement>('.board-surface')!;
    fireEvent.pointerDown(surface, { button: 0, clientX: -5000, clientY: -5000 });
    fireEvent.pointerUp(window, { clientX: -5000, clientY: -5000 });
    expect(store.selection()).toBeNull();
    expect(dimmed()).toEqual([]);
    expect(linked()).toEqual([]);
  });

  it('Escape clears it too', async () => {
    clickArrow('r-customer-dns');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(dimmed()).toEqual([]));
  });
});

describe('selecting a box', () => {
  it('lights every arrow in and out of it and the boxes at their other ends', () => {
    store.setView('birdseye');
    fireEvent.click(card('rds'));
    expect(store.selection()).toEqual({ kind: 'element', id: 'rds' });
    const ends = new Set(['rds']);
    for (const r of store.board()!.relations) if (r.from === 'rds' || r.to === 'rds') ends.add(r.from).add(r.to);
    expect(linked()).toEqual([...ends].sort());
    expect(dimmed().some((id) => ends.has(id))).toBe(false);
    expect(dimmed().length).toBeGreaterThan(0);
  });
});

describe('bending an arrow', () => {
  const grip = () => document.querySelector<HTMLElement>('.bend-handle');
  const bendOf = (id: string) => store.board()!.relations.find((r) => r.id === id)!.bend;

  it('the grip shows only for a selected arrow, in Edit mode', () => {
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    expect(grip()).toBeNull();
    store.setMode('edit');
    expect(grip()).not.toBeNull();
    store.setSelection(null);
    expect(grip()).toBeNull();
  });

  const views: ('levels' | 'birdseye')[] = ['levels', 'birdseye'];
  it.each(views)('in %s, dragging the grip bends it by the distance dragged, as one undo', (view) => {
    store.setMode('edit');
    store.setView(view);
    clickArrow('r-customer-dns');
    const at = { left: parseFloat(grip()!.style.left), top: parseFloat(grip()!.style.top) };
    fireEvent.pointerDown(grip()!, { button: 0, clientX: 300, clientY: 300 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 340 });
    fireEvent.pointerMove(window, { clientX: 300, clientY: 380 });
    fireEvent.pointerUp(window, { clientX: 300, clientY: 380 });
    const bend = bendOf('r-customer-dns')!;
    expect(bend).toBeDefined();
    // The grip moved with the pointer, and is now drawn as bent.
    expect(parseFloat(grip()!.style.top) - at.top).toBeCloseTo(80, 0);
    expect(parseFloat(grip()!.style.left)).toBeCloseTo(at.left, 0);
    expect(grip()!.classList.contains('bent')).toBe(true);
    expect(Math.abs(bend.y)).toBeGreaterThan(0);
    store.undo();
    expect(bendOf('r-customer-dns')).toBeUndefined();
  });

  it('double-clicking the grip, or Straighten in the inspector, takes the bend away', () => {
    store.setMode('edit');
    store.edit({ type: 'setBend', id: 'r-customer-dns', at: { x: 0, y: 90 } });
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    fireEvent.dblClick(grip()!);
    expect(bendOf('r-customer-dns')).toBeUndefined();
    store.edit({ type: 'setBend', id: 'r-customer-dns', at: { x: 0, y: 90 } });
    fireEvent.click(screen.getByRole('button', { name: 'Straighten' }));
    expect(bendOf('r-customer-dns')).toBeUndefined();
  });

  it('a bent arrow is still clicked where it is drawn', () => {
    store.edit({ type: 'setBend', id: 'r-customer-dns', at: { x: 0, y: 200 } });
    store.setSelection(null);
    clickArrow('r-customer-dns');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
  });
});
