// Reopening a past run from the dock: real PGlite, store and simulator, with
// only Go faked.
import { pick } from '../../test/select';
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
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const list = () => screen.getByLabelText<HTMLButtonElement>(/Past runs/);
const choose = (runId: string) => pick(list(), runId);

describe('the past runs list', () => {
  // A re-run records nothing, so the list is not remade: it went on naming the
  // opened run, and picking that again changed nothing.
  it('names the run that was opened only while the replay is that run', async () => {
    fireEvent.click(await screen.findByText('Open the AWS sample'));
    await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
    await store.runWorkflow('checkout');
    const [run] = store.runs();
    const ran = structuredClone(store.trace());
    expect(list().value).toBe('');

    choose(run.id);
    await waitFor(() => expect(list().value).toBe(run.id));

    store.edit({ type: 'setTransforms', scope: { kind: 'board' }, transforms: [] });
    await waitFor(() => expect(store.trace()).not.toEqual(ran));
    expect(list().value).toBe('');

    choose(run.id);
    await waitFor(() => expect(store.trace()).toEqual(ran));
    expect(list().value).toBe(run.id);
  });
});
