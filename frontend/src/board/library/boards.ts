// The saved boards: listing them, opening and closing one, and creating,
// renaming, deleting, importing and exporting them. The store owns the open
// board; this only asks it to show another.
import type { PGliteInterface } from '@electric-sql/pglite';
import { createSignal } from 'solid-js';
import type { Board, BoardImportResult } from '../../types';
import type { Persister } from '../db/persist';
import * as repo from '../db/repo';
import type { EditOp } from '../model/edits';
import { newId } from '../model/ids';
import { sampleBoard, SAMPLES, type SampleId } from '../sample';
import type { BoardBridge, Notice } from '../store';
import { copyName } from '../model/names';
import { boardsIn } from './tree';

export interface BoardLibraryDeps {
  db: PGliteInterface;
  persister: Persister;
  bridge: BoardBridge;
  /** The open board, or null. */
  board: () => Board | null;
  /** Writes every pending edit. */
  flush: () => Promise<void>;
  /** Makes b the open board (null: none), with the view reset round it. */
  show: (b: Board | null) => Promise<void>;
  /** Edits the open board, so a rename of it can be undone. */
  edit: (op: EditOp) => boolean;
  setNotice: (n: Notice) => void;
  fail: (e: unknown, prefix?: string) => undefined;
  /** The folder a new board goes into: at home, a project made and named for it. */
  folderFor: (name: string) => Promise<string>;
  /** Called as a board is opened, so browsing follows it. */
  onOpen: (id: string) => Promise<void>;
}

export function createBoardLibrary(deps: BoardLibraryDeps) {
  const { db, persister, bridge, board, flush, show, edit, setNotice, fail, folderFor, onOpen } = deps;
  const [boards, setBoards] = createSignal<repo.BoardSummary[]>([]);

  const refresh = async () => {
    setBoards(await repo.listBoards(db));
  };

  /** A board as stored, without opening it: for a card's picture. */
  const read = (id: string) => repo.loadBoard(db, id);

  const open = async (id: string) => {
    await flush();
    // The board left behind has its new size in the list.
    await refresh();
    const b = await repo.loadBoard(db, id);
    if (!b) return fail(`board ${id} no longer exists`);
    await onOpen(id);
    await show(b);
  };

  const close = async () => {
    await flush();
    await refresh();
    await show(null);
  };

  const takenBoardIds = async () => new Set((await repo.listBoards(db)).map((b) => b.id));

  /**
   * Inserts a board under a fresh id if its own is taken: an import never
   * overwrites. At home it gets a project named `project`. It is called a
   * copy only where a board of its name already is.
   */
  const insertFresh = async (b: Board, project: string) => {
    const taken = await takenBoardIds();
    const folderId = await folderFor(project);
    let fresh = b;
    if (taken.has(b.id)) {
      const names = new Set(boardsIn(await repo.listBoards(db), folderId).map((x) => x.name));
      fresh = { ...b, id: newId(b.id, taken), name: names.has(b.name) ? copyName(b.name, names) : b.name };
    }
    await repo.insertBoard(db, fresh, folderId);
    persister.schedule();
    await refresh();
    await open(fresh.id);
    return fresh;
  };

  const create = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return fail('a board needs a name');
    const taken = await takenBoardIds();
    return insertFresh({ id: newId(trimmed, taken), name: trimmed, version: 1, elements: [], relations: [] }, trimmed);
  };

  const createSample = (id: SampleId = 'aws') => insertFresh(sampleBoard(id), SAMPLES[id].label);

  /**
   * Renames any board in the list. The open one goes through the edit
   * pipeline, so the rename can be undone and is saved with its contents;
   * any other is renamed in place without being opened.
   */
  const rename = async (id: string, name: string) => {
    const next = name.trim();
    if (!next) return fail('a board needs a name');
    const current = board();
    if (current?.id === id) {
      if (next !== current.name) edit({ type: 'renameBoard', name: next });
      await flush();
    } else {
      if (!(await repo.renameBoard(db, id, next))) return fail(`board ${id} no longer exists`);
      persister.schedule();
    }
    await refresh();
  };

  const remove = async (id: string) => {
    if (board()?.id === id) await close();
    await repo.deleteBoard(db, id);
    persister.schedule();
    await refresh();
  };

  const importFile = async () => {
    let res: BoardImportResult;
    try {
      res = await bridge.ImportBoard();
    } catch (e) {
      return fail(e, 'import failed: ');
    }
    if (res.errors?.length) {
      setNotice({ kind: 'error', text: `${res.path || 'the file'} is not a valid board`, details: res.errors });
      return;
    }
    if (!res.board) return; // cancelled
    const b = await insertFresh(res.board, res.board.name);
    setNotice({ kind: 'info', text: `imported ${b.name}` });
  };

  const exportCurrent = async () => {
    const b = board();
    if (!b) return;
    try {
      const path = await bridge.ExportBoard(b);
      if (path) setNotice({ kind: 'info', text: `exported to ${path}` });
    } catch (e) {
      fail(e, 'export failed: ');
    }
  };

  return { boards, refresh, read, open, close, create, createSample, rename, remove, importFile, exportCurrent };
}
