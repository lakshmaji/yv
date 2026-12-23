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
  // jsdom lays nothing out; give the canvas a size so the camera fits as it does in the app.
  const sized = (dim: 'clientWidth' | 'clientHeight', px: number) => vi.spyOn(HTMLElement.prototype, dim, 'get')
    .mockImplementation(function (this: HTMLElement) { return this.classList.contains('board-canvas') ? px : 0; });
  sized('clientWidth', 1000);
  sized('clientHeight', 600);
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

/** Clicks the canvas background `t` of the way along the arrow standing for relationId. */
function clickArrow(relationId: string, t = 0.5) {
  const b = store.board()!;
  const sc = store.view() === 'birdseye' ? buildBirdsEyeScene(b, store.hierarchy()) : buildScene(b, store.hierarchy(), store.focus());
  const e = sc.edges.find((x) => x.relationIds.includes(relationId))!;
  const mid = pointAlong(e.points, t);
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
    // Off its middle: there it crosses r-handler-sqs, which is drawn on top
    // and so is what a press there grabs.
    clickArrow('r-repo-rds', 0.4);
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-repo-rds' });
    const r = store.board()!.relations.find((x) => x.id === 'r-repo-rds')!;
    expect(linked()).toEqual([r.from, r.to].sort());
    // Frames stay as they are.
    expect(document.querySelectorAll('.node-group.dim').length).toBe(0);
  });

  it("in bird's-eye, a frame at one end is ringed, not dimmed", () => {
    store.setView('birdseye');
    store.edit({ type: 'addRelation', relation: { id: 'r-customer-shop', from: 'customer', to: 'shop' } });
    clickArrow('r-customer-shop');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-shop' });
    expect(card('shop').classList.contains('node-group')).toBe(true);
    expect(linked()).toEqual(['customer', 'shop']);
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

describe('drawing an arrow by hand', () => {
  const handles = (kind: string) => [...document.querySelectorAll<HTMLElement>(`.route-handle.route-${kind}`)];
  const routeOf = (id: string) => store.board()!.relations.find((r) => r.id === id)!.route;
  const at = (el: HTMLElement) => ({ clientX: parseFloat(el.style.left), clientY: parseFloat(el.style.top) });
  const drag = (el: Element, from: { clientX: number; clientY: number }, d: { x: number; y: number }) => {
    fireEvent.pointerDown(el, { button: 0, ...from });
    fireEvent.pointerMove(window, { clientX: from.clientX + d.x / 2, clientY: from.clientY + d.y / 2 });
    fireEvent.pointerMove(window, { clientX: from.clientX + d.x, clientY: from.clientY + d.y });
    fireEvent.pointerUp(window, { clientX: from.clientX + d.x, clientY: from.clientY + d.y });
  };
  const drawn = () => {
    const b = store.board()!;
    const sc = store.view() === 'birdseye' ? buildBirdsEyeScene(b, store.hierarchy()) : buildScene(b, store.hierarchy(), store.focus());
    return sc.edges.find((x) => x.relationIds.includes('r-customer-dns'))!;
  };
  const axisAligned = (ps: { x: number; y: number }[]) => ps.every((p, i) => i === 0 || Math.abs(p.x - ps[i - 1].x) < 1e-6 || Math.abs(p.y - ps[i - 1].y) < 1e-6);

  it('handles show only for a selected arrow, in Edit mode', () => {
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    expect(handles('end')).toHaveLength(0);
    store.setMode('edit');
    expect(handles('end')).toHaveLength(2);
    store.setSelection(null);
    expect(handles('end')).toHaveLength(0);
  });

  const cases = (['levels', 'birdseye'] as const).flatMap((view) =>
    (['straight', 'curved', 'orthogonal'] as EdgeStyle[]).map((style) => ({ view, style })));
  it.each(cases)('in $view, $style: pressing the line itself and dragging draws it, as one undo', ({ view, style }) => {
    store.edit({ type: 'setLook', edgeStyle: style });
    store.setMode('edit');
    store.setView(view);
    store.setSelection(null);
    const before = drawn().points;
    const c = camera();
    const mid = pointAlong(before, 0.5);
    const press = { clientX: mid.x * c.k + c.tx, clientY: mid.y * c.k + c.ty };
    drag(document.querySelector('.board-surface')!, press, { x: 30, y: 60 });
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
    expect(routeOf('r-customer-dns')).toBeDefined();
    const after = drawn().points;
    expect(after).not.toEqual(before);
    if (style === 'orthogonal') expect(axisAligned(after)).toBe(true);
    else {
      // A new corner, where the pointer let go, with a handle on it.
      expect(routeOf('r-customer-dns')!.via).toHaveLength(1);
      const corner = handles('corner');
      expect(corner).toHaveLength(1);
      expect(at(corner[0]).clientX).toBeCloseTo(press.clientX + 30, 0);
      expect(at(corner[0]).clientY).toBeCloseTo(press.clientY + 60, 0);
    }
    store.undo();
    expect(routeOf('r-customer-dns')).toBeUndefined();
  });

  it('a press on the line that does not move only selects it', () => {
    store.setMode('edit');
    clickArrow('r-customer-dns');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
    expect(routeOf('r-customer-dns')).toBeUndefined();
  });

  it('a bent arrow has a handle per run, and dragging one moves that run square to itself', () => {
    store.edit({ type: 'setLook', edgeStyle: 'orthogonal' });
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const runs = handles('segment');
    expect(runs.length).toBeGreaterThan(0);
    const run = runs[0];
    const across = run.classList.contains('across');
    drag(run, at(run), across ? { x: 0, y: 20 } : { x: 20, y: 0 });
    expect(routeOf('r-customer-dns')).toMatchObject({ from: expect.any(Object), to: expect.any(Object) });
    expect(axisAligned(drawn().points)).toBe(true);
  });

  it('a "+" adds a corner, and double-clicking a corner takes it away', () => {
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const plus = handles('insert');
    expect(plus).toHaveLength(1);
    drag(plus[0], at(plus[0]), { x: 0, y: 50 });
    expect(routeOf('r-customer-dns')!.via).toHaveLength(1);
    expect(handles('insert')).toHaveLength(2);
    fireEvent.dblClick(handles('corner')[0]);
    expect(routeOf('r-customer-dns')).toBeUndefined();
  });

  // The same edits without a pointer: every handle is a focusable button.
  it('the keyboard draws it too: Enter adds a corner, arrows move it and keep focus, Delete removes it', () => {
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const all = [...document.querySelectorAll<HTMLElement>('.route-handle')];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((h) => h.tabIndex === 0)).toBe(true);

    handles('insert')[0].focus();
    // Not prevented by the board: it is the handle's, and only the handle's.
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Enter' })).toBe(false);
    expect(routeOf('r-customer-dns')!.via).toHaveLength(1);
    const before = routeOf('r-customer-dns')!.via![0];

    const corner = handles('corner')[0];
    corner.focus();
    const x0 = at(corner).clientX;
    fireEvent.keyDown(corner, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(corner);
    expect(routeOf('r-customer-dns')!.via![0].x - before.x).toBeCloseTo(16, 0);
    expect(at(corner).clientX - x0).toBeCloseTo(16 * camera().k, 0);

    fireEvent.keyDown(corner, { key: 'Delete' });
    expect(routeOf('r-customer-dns')).toBeUndefined();
    // Delete took the corner, not the arrow.
    expect(store.board()!.relations.some((r) => r.id === 'r-customer-dns')).toBe(true);
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
  });

  // Moving an end run gives it a stub, which renumbers the runs after it:
  // focus has to follow the run that moved, not stay on its old slot.
  it('arrow keys on a bent run keep focus on that run as it moves', () => {
    store.edit({ type: 'setLook', edgeStyle: 'orthogonal' });
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const run = handles('segment')[0];
    const across = run.classList.contains('across');
    const key = across ? 'ArrowDown' : 'ArrowRight';
    const coord = (h: HTMLElement) => (across ? at(h).clientY : at(h).clientX);
    const start = coord(run);
    run.focus();
    fireEvent.keyDown(run, { key });
    fireEvent.keyDown(document.activeElement!, { key });
    const focused = document.activeElement as HTMLElement;
    expect(focused.classList.contains('route-segment')).toBe(true);
    expect(coord(focused) - start).toBeCloseTo(16 * camera().k, 0);
  });

  // Excalidraw's three arrow types, each with its own points to drag.
  const types: { style: EdgeStyle; check: () => void }[] = [
    { style: 'straight', check: () => {
      expect(handles('end')).toHaveLength(2);
      expect(handles('insert')).toHaveLength(1);
      expect(handles('segment')).toHaveLength(0);
    } },
    { style: 'curved', check: () => {
      expect(handles('end')).toHaveLength(2);
      // Its add-a-point dot sits on the curve itself.
      const dot = handles('insert');
      expect(dot).toHaveLength(1);
      const c = camera();
      const p = { x: (at(dot[0]).clientX - c.tx) / c.k, y: (at(dot[0]).clientY - c.ty) / c.k };
      const path = drawn().points;
      const near = Math.min(...path.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
      expect(near).toBeLessThan(6);
    } },
    { style: 'orthogonal', check: () => {
      expect(handles('end')).toHaveLength(2);
      expect(handles('segment').length).toBeGreaterThan(0);
      expect(handles('insert')).toHaveLength(0);
    } },
  ];
  it.each(types)('a $style arrow chosen in the panel shows its own points', ({ style, check }) => {
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const label = { straight: 'Straight', curved: 'Curved', orthogonal: 'Elbow', bus: 'Bus' }[style];
    fireEvent.click(screen.getByRole('radio', { name: `Arrow type: ${label}` }));
    expect(drawn().edit!.style).toBe(style);
    check();
  });

  it('a new arrow type starts from its own path: the old corners go', () => {
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const plus = handles('insert');
    drag(plus[0], at(plus[0]), { x: 0, y: 50 });
    expect(routeOf('r-customer-dns')!.via).toHaveLength(1);
    fireEvent.click(screen.getByRole('radio', { name: 'Arrow type: Curved' }));
    expect(routeOf('r-customer-dns')).toBeUndefined();
    expect(handles('corner')).toHaveLength(0);
  });

  it('an end dragged round its box pins it to the side it was dropped on', () => {
    store.setMode('edit');
    store.setView('birdseye');
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const start = drawn().edit!.a;
    const c = camera();
    const end = handles('end')[0];
    // Down past the bottom of the box the arrow leaves.
    const target = { x: start.x + start.w / 2, y: start.y + start.h + 30 };
    const from = at(end);
    drag(end, from, { x: target.x * c.k + c.tx - from.clientX, y: target.y * c.k + c.ty - from.clientY });
    expect(routeOf('r-customer-dns')!.from).toEqual({ side: 'bottom', at: 0.5 });
    expect(handles('end')[0].classList.contains('pinned')).toBe(true);
  });

  it('Reset route in the inspector, and Reset drawn arrows in Arrange, hand it back', () => {
    store.setMode('edit');
    store.edit({ type: 'setRoute', id: 'r-customer-dns', route: { via: [{ x: 0, y: 90 }] } });
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    fireEvent.click(screen.getByRole('button', { name: 'Reset route' }));
    expect(routeOf('r-customer-dns')).toBeUndefined();
    store.edit({ type: 'setRoute', id: 'r-customer-dns', route: { via: [{ x: 0, y: 90 }] } });
    fireEvent.click(screen.getByRole('button', { name: 'Arrange ▾' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset drawn arrows' }));
    expect(store.board()!.relations.some((r) => r.route)).toBe(false);
  });

  // A line standing for several connections has nothing to drag: the inspector says where one can be drawn.
  const hints: { name: string; view: 'levels' | 'birdseye'; rolledUp: boolean; drag: boolean }[] = [
    { name: 'a line of its own, in levels, can be dragged', view: 'levels', rolledUp: false, drag: true },
    { name: 'a rolled-up line, in levels, cannot', view: 'levels', rolledUp: true, drag: false },
    { name: 'the same connection, in bird\'s-eye, can', view: 'birdseye', rolledUp: true, drag: true },
  ];
  it.each(hints)('inspector hint: $name', ({ view, rolledUp, drag }) => {
    // Customer → Route 53 is drawn alone at the top; a second line into the
    // Shop Platform rolls both into one Customer → Shop Platform line.
    if (rolledUp) store.edit({ type: 'addRelation', relation: { id: 'r-customer-cdn', from: 'customer', to: 'cloudfront' } });
    expect(buildScene(store.board()!, store.hierarchy(), null).edges.find((e) => e.relationIds.includes('r-customer-dns'))!.relationIds.length)
      .toBe(rolledUp ? 2 : 1);
    store.setView(view);
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    expect(screen.queryByText(/drag this arrow's line/) !== null).toBe(drag);
    expect(screen.queryByText(/open a box, or switch to Bird's-eye/) !== null).toBe(!drag);
  });

  const edits: { name: string; view: 'levels' | 'birdseye'; run: () => void }[] = (['levels', 'birdseye'] as const).flatMap((view) => [
    { name: 'a route set', view, run: () => { store.edit({ type: 'setRoute', id: 'r-customer-dns', route: { via: [{ x: 0, y: 90 }] } }); } },
    { name: 'a line dragged', view, run: () => {
      const e = drawn(), c = camera(), mid = pointAlong(e.points, 0.5);
      drag(document.querySelector('.board-surface')!, { clientX: mid.x * c.k + c.tx, clientY: mid.y * c.k + c.ty }, { x: 20, y: 40 });
    } },
    { name: 'a relation relabelled', view, run: () => { store.edit({ type: 'updateRelation', id: 'r-customer-dns', patch: { label: 'x' } }); } },
  ]);
  it.each(edits)('in $view, $name leaves a zoomed view where it was', ({ view, run }) => {
    store.setMode('edit');
    store.setView(view);
    fireEvent.wheel(document.querySelector('.board-canvas')!, { deltaY: -400, clientX: 200, clientY: 150 });
    const before = camera();
    run();
    expect(routeOf('r-customer-dns') !== undefined || store.board()!.relations.some((r) => r.label === 'x')).toBe(true);
    expect(camera()).toEqual(before);
  });

  it('a drawn arrow is still clicked where it is drawn', () => {
    store.edit({ type: 'setRoute', id: 'r-customer-dns', route: { via: [{ x: 0, y: 200 }] } });
    store.setSelection(null);
    clickArrow('r-customer-dns');
    expect(store.selection()).toEqual({ kind: 'relation', id: 'r-customer-dns' });
  });
});
