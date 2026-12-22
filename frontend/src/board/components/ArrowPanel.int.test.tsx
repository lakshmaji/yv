// The floating arrow panel, end to end under jsdom with the real store and
// PGlite: select an arrow, change its colour, width, dashes, shape and heads,
// undo, and see defaults stored as no choice at all.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardRelation } from '../../types';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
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
  await waitFor(() => expect(store.board()?.relations.length).toBeGreaterThan(0));
  store.setMode('edit');
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const panel = () => document.querySelector('[aria-label="Arrow style"]');
const first = () => store.board()!.relations.find((r) => r.mode !== 'async')!;
const rel = (id: string) => store.board()!.relations.find((r) => r.id === id)!;
const select = (id: string) => store.setSelection({ kind: 'relation', id });
const radio = (name: string) => screen.getByRole('radio', { name });
const checked = (name: string) => radio(name).getAttribute('aria-checked') === 'true';

describe('the arrow panel', () => {
  it('shows only while an arrow is selected, not a box', () => {
    expect(panel()).toBeNull();
    select(first().id);
    expect(panel()).not.toBeNull();
    store.setSelection({ kind: 'element', id: store.board()!.elements[0].id });
    expect(panel()).toBeNull();
    expect(document.querySelector('[aria-label="Box colours"]')).not.toBeNull();
  });

  it('starts on the defaults: thin, solid, the board shape, no start head, a triangle', () => {
    select(first().id);
    for (const n of ['Stroke: default', 'Stroke width: Thin', 'Stroke style: Solid', 'Start: None', 'End: Triangle']) expect(checked(n), n).toBe(true);
    const shape = { straight: 'Straight', curved: 'Curved', orthogonal: 'Elbow', bus: 'Bus' }[store.board()!.edgeStyle ?? 'straight'];
    expect(checked(`Arrow type: ${shape}`)).toBe(true);
  });

  const picks: { name: string; click: string; want: Partial<BoardRelation> }[] = [
    { name: 'a stroke colour', click: 'Stroke: #e03131', want: { color: '#e03131' } },
    { name: 'a bold line', click: 'Stroke width: Bold', want: { strokeWidth: 'bold' } },
    { name: 'an extra bold line', click: 'Stroke width: Extra bold', want: { strokeWidth: 'extra' } },
    { name: 'dashes', click: 'Stroke style: Dashed', want: { strokeStyle: 'dashed' } },
    { name: 'dots', click: 'Stroke style: Dotted', want: { strokeStyle: 'dotted' } },
    { name: 'a curve', click: 'Arrow type: Curved', want: { edgeStyle: 'curved' } },
    { name: 'a bus', click: 'Arrow type: Bus', want: { edgeStyle: 'bus' } },
    { name: 'a dot at the start', click: 'Start: Dot', want: { startHead: 'dot' } },
    { name: 'an open arrow at the end', click: 'End: Arrow', want: { endHead: 'arrow' } },
    { name: 'a bar at the end', click: 'End: Bar', want: { endHead: 'bar' } },
  ];
  it.each(picks)('$name: stored, shown as chosen, and undone', ({ click, want }) => {
    const id = first().id;
    select(id);
    fireEvent.click(radio(click));
    expect(rel(id)).toMatchObject(want);
    expect(checked(click)).toBe(true);
    store.undo();
    for (const k of Object.keys(want)) expect(k in rel(id), k).toBe(false);
  });

  it('a choice equal to the default is stored as no choice', () => {
    const id = first().id;
    select(id);
    fireEvent.click(radio('Stroke width: Bold'));
    fireEvent.click(radio('Stroke width: Thin'));
    fireEvent.click(radio('End: Dot'));
    fireEvent.click(radio('End: Triangle'));
    fireEvent.click(radio('Stroke style: Dashed'));
    fireEvent.click(radio('Stroke style: Solid'));
    for (const k of ['strokeWidth', 'endHead', 'strokeStyle']) expect(k in rel(id), k).toBe(false);
  });

  it("the board's own shape hands the arrow back to the board", () => {
    store.edit({ type: 'setLook', edgeStyle: 'orthogonal' });
    const id = first().id;
    select(id);
    fireEvent.click(radio('Arrow type: Curved'));
    expect(rel(id).edgeStyle).toBe('curved');
    fireEvent.click(radio('Arrow type: Elbow'));
    expect('edgeStyle' in rel(id)).toBe(false);
  });

  it('an async arrow starts dashed, and can be made solid', () => {
    const id = first().id;
    store.edit({ type: 'updateRelation', id, patch: { mode: 'async' } });
    select(id);
    expect(checked('Stroke style: Dashed')).toBe(true);
    fireEvent.click(radio('Stroke style: Solid'));
    expect(rel(id).strokeStyle).toBe('solid');
  });

  it('the picker takes any colour, as one undo step however long it is dragged', () => {
    const id = first().id;
    select(id);
    const before = store.board();
    const picker = screen.getByLabelText('Stroke: any colour') as HTMLInputElement;
    for (const v of ['#102030', '#203040', '#304050']) fireEvent.input(picker, { target: { value: v } });
    expect(rel(id).color).toBe('#304050');
    store.undo();
    expect(store.board()).toEqual(before);
  });

  // The arrow panel's picker and the inspector's: each use of one is its own undo step.
  const sessions = (['Stroke: any colour', 'Arrow colour'] as const).flatMap((picker) =>
    (['change', 'click'] as const).map((ends) => ({ picker, ends })));
  it.each(sessions)('$picker: a use ended by $ends is undone on its own', ({ picker, ends }) => {
    const id = first().id;
    select(id);
    const input = () => screen.getByLabelText(picker) as HTMLInputElement;
    for (const v of ['#102030', '#203040']) fireEvent.input(input(), { target: { value: v } });
    // The picker closes with its colour (change), or is opened again (click).
    fireEvent[ends](input());
    fireEvent.input(input(), { target: { value: '#304050' } });
    store.undo();
    expect(rel(id).color).toBe('#203040');
  });

  it('a press on the panel does not pan or let go of the arrow', () => {
    const id = first().id;
    select(id);
    fireEvent.pointerDown(panel()!, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 20, clientY: 20 });
    expect(store.selection()).toEqual({ kind: 'relation', id });
  });
});
