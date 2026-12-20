// The whole replay pipeline with nothing in-process: the sample board stored
// in PGlite, simulated in a real Web Worker through the host's timeout/retry
// wrapper, saved as a run, replayed through the timeline, and hot re-run
// after a transform edit.
//
// No runaway-script case here: @vitest/web-worker runs a "worker" on the test's
// own thread, so a script that never returns would hang the suite rather than
// be terminated. host.test.ts covers the timeout and retry with fake workers.
import '@vitest/web-worker';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openBoardDb, type BoardDb } from './db/client';
import { createPersister } from './db/persist';
import { loadRun } from './db/repo';
import { createSimRunner } from './sim/host';
import { createBoardStore, type BoardStore } from './store';
import type { Transform } from '../types';

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: createSimRunner(),
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
    rerunDelayMs: 1,
  });
  await store.createSample();
});
afterEach(async () => {
  store.dispose();
  await db.close();
});

const until = async (ok: () => boolean, ms = 10_000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe('sample board → PGlite → worker → timeline', () => {
  const cases: { workflow: string; status: number }[] = [
    { workflow: 'checkout', status: 200 },
    { workflow: 'checkout-no-token', status: 401 },
    { workflow: 'blocked', status: 403 },
  ];

  it.each(cases)('$workflow answers $status and is saved as a run that replays identically', async ({ workflow, status }) => {
    await store.runWorkflow(workflow);
    const t = store.trace()!;
    expect(t.outcome.status).toBe(status);
    expect(store.timeline()).toMatchObject({ length: t.frames.length, cursor: 0, playing: false });

    const [run] = store.runs();
    expect(run.workflowId).toBe(workflow);
    expect(await loadRun(db, store.board()!.id, run.id)).toEqual(t);

    // Travel somewhere, then reopen the saved run from the database.
    store.replay({ type: 'last' });
    await store.openRun(run.id);
    expect(store.trace()).toEqual(t);
  });

  it('the same seed gives the same trace on every run', async () => {
    await store.runWorkflow('checkout');
    const first = store.trace();
    await store.runWorkflow('checkout');
    expect(store.trace()).toEqual(first);
    expect(store.runs()).toHaveLength(2);
  });

  it('a transform edited mid-replay changes the packet at the hop being watched', async () => {
    await store.runWorkflow('checkout');
    const at = store.trace()!.frames.findIndex((f) => f.kind === 'arrive' && f.at === 'alb');
    expect(at).toBeGreaterThan(0);
    store.replay({ type: 'jumpTo', index: at });
    expect(store.frame()!.packet.headers?.['x-traced']).toBeUndefined();

    const tag: Transform = { id: 'trace-tag', name: 'Tag', ops: [{ op: 'setHeader', args: { name: 'X-Traced', value: 'yes' } }] };
    const before = store.trace();
    store.edit({ type: 'setTransforms', scope: { kind: 'board' }, transforms: [tag] });
    await until(() => store.trace() !== before);

    // The re-run kept the cursor at the same hop, and the packet there changed.
    expect(store.timeline().cursor).toBe(at);
    const later = store.trace()!.frames.slice(at).find((f) => f.at === 'alb' && f.transform?.id === 'trace-tag');
    expect(later?.packet.headers?.['x-traced']).toBe('yes');
    // A hot re-run is not a run the user asked for.
    expect(store.runs()).toHaveLength(1);
  });
});
