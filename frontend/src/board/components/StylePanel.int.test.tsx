// The floating colour panel, end to end under jsdom with the real store and
// PGlite: select a box, colour it or its whole level, undo, reset.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
/** A box on the open level, and another at the same C4 level if there is one. */
function boxes() {
  const ids = [...document.querySelectorAll<HTMLElement>('.node-card:not(.node-group):not(.ghost)')].map((c) => c.dataset.nodeId!);
  const h = store.hierarchy();
  const first = ids[0];
  const twin = ids.find((id) => id !== first && h.byId.get(id)!.level === h.byId.get(first)!.level);
  return { first, twin, level: h.byId.get(first)!.level };
}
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

  it('"Every <level>" sets the board default, which a box\'s own colour beats', () => {
    const { first, twin, level } = boxes();
    select(first);
    fireEvent.click(screen.getByRole('button', { name: `Every ${level}` }));
    fireEvent.click(screen.getByRole('radio', { name: 'Background: #ffec99' }));
    expect(store.board()!.levelColors).toEqual({ [level]: { fill: '#ffec99' } });
    expect(el(first).fill).toBeUndefined();
    expect(card(first).style.getPropertyValue('--node-fill')).toBe('#ffec99');
    if (twin) {
      store.edit({ type: 'setBoxColors', ids: [twin], fill: '#ffc9c9' });
      expect(card(twin).style.getPropertyValue('--node-fill')).toBe('#ffc9c9');
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Background: default' }));
    expect(store.board()!.levelColors).toBeUndefined();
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

  it('"Use the <level> colours" drops the box\'s own', () => {
    const { first, level } = boxes();
    store.edit({ type: 'setBoxColors', ids: [first], fill: '#abc', stroke: '#def' });
    select(first);
    fireEvent.click(screen.getByRole('button', { name: `Use the ${level} colours` }));
    expect(el(first).fill).toBeUndefined();
    expect(el(first).stroke).toBeUndefined();
    expect(screen.queryByRole('button', { name: `Use the ${level} colours` })).toBeNull();
  });

  it('a press on the panel does not pan or let go of the box', () => {
    const { first } = boxes();
    select(first);
    fireEvent.pointerDown(panel()!, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 20, clientY: 20 });
    expect(store.selection()).toEqual({ kind: 'element', id: first });
  });
});
