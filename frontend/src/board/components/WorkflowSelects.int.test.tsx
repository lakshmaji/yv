// The dropdowns that name a workflow and its entry, across edits that remake
// their options: real PGlite and store, with only Go faked.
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
  // jsdom has no 2D context; the surfaces already skip painting without one.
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

const dock = () => document.querySelector<HTMLSelectElement>('.dock-workflow select')!;
const entersAt = () => screen.getByLabelText<HTMLSelectElement>(/Enters at/);
const shown = (s: HTMLSelectElement) => [s.value, s.selectedOptions[0]?.textContent];
const workflow = () => store.board()!.workflows!.find((w) => w.id === 'checkout')!;

describe('after an edit', () => {
  it('the dock still names the workflow that was edited', async () => {
    await store.selectWorkflow('checkout');
    expect(shown(dock())).toEqual(['checkout', workflow().name]);
    store.edit({ type: 'updateWorkflow', id: 'checkout', patch: { name: 'Pay' } });
    expect(shown(dock())).toEqual(['checkout', 'Pay']);
  });

  it('the inspector still names the box the workflow enters at', async () => {
    await store.selectWorkflow('checkout');
    store.setSelection({ kind: 'workflow', id: 'checkout' });
    const before = shown(entersAt());
    expect(before[0]).toBe(workflow().entry);
    // Another box renamed, as an undo would do it, with the workflow untouched.
    // Renamed to sort first in the list, ahead of the entry.
    store.edit({ type: 'updateElement', id: 'email', patch: { name: 'Alerts' } });
    expect(shown(entersAt())).toEqual(before);
  });
});
