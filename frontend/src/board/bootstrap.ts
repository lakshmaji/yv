// Opens the board database from the snapshot the host keeps and builds the
// store. Called once, the first time the board is shown, so a user who never
// opens it never loads PGlite's WASM.
import { base64ToBlob, blobToBase64, dumpBoardDb, openBoardDb } from './db/client';
import { createPersister, setAsideFirst } from './db/persist';
import type { BoardHost } from './ports';
import { createSimRunner } from './sim/host';
import { saveBeforeQuit } from '../lib/quitFlush';
import { createBoardStore, type BoardStore } from './store';

export async function bootBoard(host: BoardHost): Promise<BoardStore> {
  const snap = await host.LoadBoardSnapshot();
  let db;
  let notice = snap.notice ?? null;
  // Set when the snapshot on disk could not be opened. This session starts
  // empty, so its first save must not replace that file (it may be a newer
  // build's boards): Go moves it aside first, and says where.
  let unopened: string | null = null;
  try {
    db = await openBoardDb(snap.data ? base64ToBlob(snap.data) : undefined);
  } catch (e) {
    unopened = (e as Error).message;
    db = await openBoardDb();
    notice = `the saved board database could not be opened (${unopened}); started an empty one — the saved file is kept, and moved aside before anything here is saved`;
  }
  let reportError: (m: string) => void = () => {};
  let reportSetAside: (m: string) => void = () => {};
  const save = (b64: string) => host.SaveBoardSnapshot(b64);
  const reason = unopened;
  const persister = createPersister({
    dump: async () => blobToBase64(await dumpBoardDb(db)),
    save: reason === null
      ? save
      : setAsideFirst(() => host.SetAsideBoardSnapshot(reason), save, (m) => reportSetAside(m)),
    onError: (m) => reportError(m),
  });
  const store = createBoardStore({ db, persister, sim: createSimRunner(), bridge: host, components: host });
  reportError = (m) => store.setNotice({ kind: 'error', text: `could not save boards to disk: ${m}` });
  reportSetAside = (m) => store.setNotice({ kind: 'info', text: m });
  if (notice) store.setNotice({ kind: 'error', text: notice });
  await Promise.all([store.refresh(), store.loadComponents()]);
  saveBeforeQuit(() => store.flush(), store.unsaved);
  return store;
}
