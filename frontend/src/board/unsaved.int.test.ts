// Whether the store says an edit is still unsaved, which is what the web page
// asks before it lets itself be closed. Real PGlite, its writes held or failed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openBoardDb, type BoardDb } from './db/client';
import { createPersister } from './db/persist';
import { loadBoard } from './db/repo';
import { createBoardStore, type BoardStore } from './store';

let db: BoardDb;
let store: BoardStore;
let held: Promise<void> | null;
let failing: boolean;

beforeEach(async () => {
  held = null;
  failing = false;
  db = await openBoardDb();
  const write = db.transaction.bind(db);
  db.transaction = (async (work: Parameters<BoardDb['transaction']>[0]) => {
    await held;
    if (failing) throw new Error('disk full');
    return write(work);
  }) as BoardDb['transaction'];
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: () => Promise.reject(new Error('not used')) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
  });
  await store.create('Mine');
  await store.flush();
});
afterEach(async () => {
  store.dispose();
  await db.close();
});

const rename = (name: string) => store.edit({ type: 'renameBoard', name });
const stored = async () => (await loadBoard(db, store.board()!.id))?.name;
const hold = () => {
  let release = () => {};
  held = new Promise<void>((resolve) => (release = resolve));
  return release;
};

describe('unsaved', () => {
  it.each<{ name: string; act: () => Promise<unknown>; unsaved: boolean }>([
    { name: 'nothing has changed', act: async () => {}, unsaved: false },
    { name: 'an edit is waiting for its timer', act: async () => rename('A'), unsaved: true },
    {
      name: 'a write that flush started is still under way',
      act: async () => {
        rename('A');
        hold();
        void store.flush();
        await Promise.resolve();
      },
      unsaved: true,
    },
    {
      name: 'the write failed',
      act: async () => {
        rename('A');
        failing = true;
        await store.flush();
      },
      unsaved: true,
    },
    {
      name: 'another edit came in during a write that has since ended',
      act: async () => {
        rename('A');
        const release = hold();
        const flushing = store.flush();
        rename('B');
        release();
        await flushing;
      },
      unsaved: true,
    },
  ])('is $unsaved when $name', async ({ act, unsaved }) => {
    await act();
    expect(store.unsaved()).toBe(unsaved);
    held = null;
  });

  it('a later flush writes what a failed one could not', async () => {
    rename('A');
    failing = true;
    await store.flush();
    failing = false;
    await store.flush();
    expect(await stored()).toBe('A');
    expect(store.unsaved()).toBe(false);
  });
});
