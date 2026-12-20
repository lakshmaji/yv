// Opens the board database from the snapshot Go keeps and builds the store.
// Called once, the first time the Board tab is opened, so a user who never
// opens it never loads PGlite's WASM.
import type { BoardSnapshot } from '../types';
import { base64ToBlob, blobToBase64, dumpBoardDb, openBoardDb } from './db/client';
import { createPersister } from './db/persist';
import { createSimRunner } from './sim/host';
import { createBoardStore, type BoardBridge, type BoardStore, type ComponentBridge } from './store';

export interface GoBoardApi extends BoardBridge, ComponentBridge {
  LoadBoardSnapshot(): Promise<BoardSnapshot>;
  SaveBoardSnapshot(b64: string): Promise<string>;
}

export async function bootBoard(go: GoBoardApi): Promise<BoardStore> {
  const snap = await go.LoadBoardSnapshot();
  let db;
  let notice = snap.notice ?? null;
  try {
    db = await openBoardDb(snap.data ? base64ToBlob(snap.data) : undefined);
  } catch (e) {
    // A snapshot Go could read but PGlite cannot (or one from a newer build)
    // is not thrown away here: Go still has it on disk until the next save,
    // which is why the user is told rather than silently given a blank slate.
    db = await openBoardDb();
    notice = `the saved board database could not be opened (${(e as Error).message}); started an empty one — the old file is untouched until you change something`;
  }
  let reportError: (m: string) => void = () => {};
  const persister = createPersister({
    dump: async () => blobToBase64(await dumpBoardDb(db)),
    save: (b64) => go.SaveBoardSnapshot(b64),
    onError: (m) => reportError(m),
  });
  const store = createBoardStore({ db, persister, sim: createSimRunner(), bridge: go, components: go });
  reportError = (m) => store.setNotice({ kind: 'error', text: `could not save boards to disk: ${m}` });
  if (notice) store.setNotice({ kind: 'error', text: notice });
  await Promise.all([store.refresh(), store.loadComponents()]);
  // Last chance to get pending edits to disk when the window goes away.
  window.addEventListener('beforeunload', () => void store.flush());
  return store;
}
