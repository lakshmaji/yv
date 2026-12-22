// The floating colour panel, end to end under jsdom with the real store and
// PGlite: select a box, fill it with its component's colour, colour it, undo,
// reset.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import { getEntry } from '../catalog/registry';
import { hasChildren } from '../model/hierarchy';
import { KIND_COLORS } from '../render/boxColors';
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
  store.setMode('edit');
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const panel = () => document.querySelector('.style-panel');
const card = (id: string) => document.querySelector<HTMLElement>(`.node-card[data-node-id="${id}"]`)!;
/** On the open level: a box holding none (with a component), another box, and one holding boxes. */
function boxes() {
  const ids = [...document.querySelectorAll<HTMLElement>('.node-card:not(.node-group):not(.ghost)')].map((c) => c.dataset.nodeId!);
  const h = store.hierarchy();
  const leaves = ids.filter((id) => !hasChildren(h, id) && getEntry(h.byId.get(id)!.catalogId));
  const first = leaves[0];
  return { first, twin: ids.find((id) => id !== first), parent: ids.find((id) => hasChildren(h, id)) };
}
const kindColor = (id: string) => KIND_COLORS[getEntry(el(id).catalogId)!.kind];
const fillBox = () => screen.getByRole('checkbox', { name: 'Use fill colour' }) as HTMLInputElement;
const el = (id: string) => store.board()!.elements.find((e) => e.id === id)!;
const select = (id: string) => store.setSelection({ kind: 'element', id });

describe('the colour panel', () => {
  it('shows only while a box is selected', () => {
    expect(panel()).toBeNull();
    select(boxes().first);
    expect(panel()).not.toBeNull();
    store.setSelection(null);
    expect(panel()).toBeNull();
  });

  const swatches: { row: 'Background' | 'Stroke'; color: string; key: 'fill' | 'stroke'; css: string }[] = [
    { row: 'Background', color: '#a5d8ff', key: 'fill', css: '--node-fill' },
    { row: 'Stroke', color: '#e03131', key: 'stroke', css: '--node-stroke' },
  ];
  it.each(swatches)('a $row swatch colours only this box, and undoes', ({ row, color, key, css }) => {
    const { first, twin } = boxes();
    select(first);
    fireEvent.click(screen.getByRole('radio', { name: `${row}: ${color}` }));
    expect(el(first)[key]).toBe(color);
    expect(card(first).style.getPropertyValue(css)).toBe(color);
    expect(screen.getByRole('radio', { name: `${row}: ${color}` }).getAttribute('aria-checked')).toBe('true');
    if (twin) expect(card(twin).style.getPropertyValue(css)).toBe('');
    store.undo();
    expect(el(first)[key]).toBeUndefined();
  });

  it("'Use fill colour' fills the box with its component's colour, and undoes", () => {
    const { first, twin } = boxes();
    select(first);
    expect(fillBox().checked).toBe(false);
    fireEvent.click(fillBox());
    expect(el(first).filled).toBe(true);
    expect(fillBox().checked).toBe(true);
    expect(card(first).style.getPropertyValue('--node-fill')).toBe(kindColor(first));
    expect(card(first).style.getPropertyValue('--node-ink')).not.toBe('');
    if (twin) expect(card(twin).style.getPropertyValue('--node-fill')).toBe('');
    fireEvent.click(fillBox());
    expect('filled' in el(first)).toBe(false);
    expect(card(first).style.getPropertyValue('--node-fill')).toBe('');
    store.undo();
    expect(el(first).filled).toBe(true);
  });

  it('a box that holds boxes is not offered the fill', () => {
    const { parent } = boxes();
    expect(parent).toBeDefined();
    select(parent!);
    expect(panel()).not.toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'Use fill colour' })).toBeNull();
  });

  it("a box's own background beats the fill; default hands it back", () => {
    const { first } = boxes();
    select(first);
    fireEvent.click(fillBox());
    fireEvent.click(screen.getByRole('radio', { name: 'Background: #ffec99' }));
    expect(card(first).style.getPropertyValue('--node-fill')).toBe('#ffec99');
    fireEvent.click(screen.getByRole('radio', { name: 'Background: default' }));
    expect(el(first).fill).toBeUndefined();
    expect(card(first).style.getPropertyValue('--node-fill')).toBe(kindColor(first));
  });

  it('the picker takes any colour, as one undo step however long it is dragged', () => {
    const { first } = boxes();
    select(first);
    const before = store.board();
    const picker = screen.getByLabelText('Background: any colour') as HTMLInputElement;
    for (const v of ['#102030', '#203040', '#304050']) fireEvent.input(picker, { target: { value: v } });
    expect(el(first).fill).toBe('#304050');
    store.undo();
    expect(store.board()).toEqual(before);
  });

  it('"Clear my colours" drops the box\'s own, and keeps the fill', () => {
    const { first } = boxes();
    store.edit({ type: 'setBoxColors', ids: [first], fill: '#abc', stroke: '#def' });
    select(first);
    store.edit({ type: 'setBoxColors', ids: [first], filled: true });
    fireEvent.click(screen.getByRole('button', { name: 'Clear my colours' }));
    expect(el(first).fill).toBeUndefined();
    expect(el(first).stroke).toBeUndefined();
    expect(el(first).filled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Clear my colours' })).toBeNull();
  });

  it('a press on the panel does not pan or let go of the box', () => {
    const { first } = boxes();
    select(first);
    fireEvent.pointerDown(panel()!, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 20, clientY: 20 });
    expect(store.selection()).toEqual({ kind: 'element', id: first });
  });
});
