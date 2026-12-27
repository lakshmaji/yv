// The inspector's fields under jsdom: the box sizes they ask for. Layout itself
// is asserted in board.css.test.ts and was checked in WebKit.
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
    // With one the palette offers "+ New component".
    components: {
      ListBoardComponents: async () => [],
      SaveBoardComponent: async () => '',
      DeleteBoardComponent: async () => '',
      PickBoardComponentIcon: async () => ({}),
    },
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

describe('a JSON field', () => {
  const object = (keys: number) => Object.fromEntries(Array.from({ length: keys }, (_, i) => [`k${i}`, i]));
  const cases: { name: string; props: Record<string, unknown> | undefined; rows: number }[] = [
    { name: 'an empty one asks for its own minimum', props: undefined, rows: 2 },
    { name: 'a short object is shown whole', props: object(3), rows: 5 },
    { name: 'a long one stops growing and scrolls', props: object(40), rows: 12 },
  ];
  it.each(cases)('$name', async ({ props, rows }) => {
    store.edit({ type: 'updateElement', id: 'customer', patch: { props } });
    store.setSelection({ kind: 'element', id: 'customer' });
    await waitFor(() => expect(document.querySelector('.inspector .json-field')).not.toBeNull());
    expect(document.querySelector<HTMLTextAreaElement>('.inspector .json-field')!.rows).toBe(rows);
  });
});

describe('the seed field', () => {
  const field = () => document.querySelector<HTMLInputElement>('.inspector input[type="number"]')!;
  const seed = () => store.board()!.workflows!.find((w) => w.id === 'checkout')!.seed;
  // Typed one value at a time, as the browser reports it: a number half typed
  // reads as ''.
  const cases: { name: string; typed: string[]; seed: number; shown: string }[] = [
    { name: 'a whole number is taken', typed: ['7'], seed: 7, shown: '7' },
    { name: 'a negative one too, typed from its sign', typed: ['', '-3'], seed: -3, shown: '-3' },
    { name: 'an emptied field leaves the seed alone', typed: [''], seed: 5, shown: '5' },
    { name: 'a fraction is refused', typed: ['1', '', '1.5'], seed: 1, shown: '1' },
    { name: 'zero is one, as in a board file', typed: ['0'], seed: 1, shown: '1' },
  ];
  it.each(cases)('$name', async ({ typed, seed: want, shown }) => {
    store.setSelection({ kind: 'workflow', id: 'checkout' });
    await waitFor(() => expect(field()).not.toBeNull());
    for (const value of typed) fireEvent.input(field(), { target: { value } });
    fireEvent.blur(field());
    expect(seed()).toBe(want);
    expect(field().value).toBe(shown);
  });
});

describe("the component editor's latency", () => {
  it('keeps a fraction as typed', async () => {
    fireEvent.click(screen.getByText('+ New component'));
    const latency = await screen.findByLabelText<HTMLInputElement>('Latency (ms)');
    fireEvent.input(latency, { target: { value: '0.50' } });
    expect(latency.value).toBe('0.50');
  });
});
