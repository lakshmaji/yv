// Projects and folders: where boards are filed, and the folder being browsed
// (null: home, where the projects are). Moving, copying and deleting across
// folders live here; a board's own actions are in boards.ts.
import type { PGliteInterface } from '@electric-sql/pglite';
import { createSignal } from 'solid-js';
import type { Board } from '../../types';
import * as sql from '../db/folders';
import type { Persister } from '../db/persist';
import type { BoardSummary } from '../db/repo';
import { newId } from '../model/ids';
import { copyName, freeName } from '../model/names';
import { boardsIn, folderDestinations, folderNameError, folderNames, planFolderCopy, subtree } from './tree';

export interface FolderLibraryDeps {
  db: PGliteInterface;
  persister: Persister;
  boards: () => BoardSummary[];
  refreshBoards: () => Promise<void>;
  /** The open board, or null. */
  board: () => Board | null;
  /** Writes every pending edit, so a copy has them. */
  flush: () => Promise<void>;
  /** Saves and closes the open board. */
  close: () => Promise<void>;
  fail: (e: unknown, prefix?: string) => undefined;
}

export function createFolderLibrary({ db, persister, boards, refreshBoards, board, flush, close, fail }: FolderLibraryDeps) {
  const [folders, setFolders] = createSignal<sql.Folder[]>([]);
  const [folder, setFolder] = createSignal<string | null>(null);

  const refresh = async () => {
    setFolders(await sql.listFolders(db));
  };

  const changed = async () => {
    persister.schedule();
    await Promise.all([refresh(), refreshBoards()]);
  };

  const insert = async (name: string, parentId: string | null) => {
    const id = newId(name, new Set(folders().map((f) => f.id)));
    await sql.insertFolder(db, { id, parentId, name });
    await changed();
    return id;
  };

  /** A new folder inside the current one; at home, a new project, which is entered. */
  const createFolder = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return fail('a folder needs a name');
    const parent = folder();
    const taken = folderNameError(folders(), trimmed, parent);
    if (taken) return fail(taken);
    const id = await insert(trimmed, parent);
    // Its samples are waiting in it.
    if (parent === null) await openFolder(id);
    return id;
  };

  /** Where a new board goes: the current folder, or at home a project of its own. */
  const folderFor = async (name: string) =>
    folder() ?? insert(freeName(name.trim() || 'Untitled', folderNames(folders(), null)), null);

  /** Browses a folder (null: home), closing the open board. */
  const openFolder = async (id: string | null) => {
    await close();
    setFolder(id !== null && folders().some((f) => f.id === id) ? id : null);
  };

  /** The board being opened sets the current folder. */
  const followBoard = async (boardId: string) => {
    setFolder(await sql.boardFolder(db, boardId));
  };

  const renameFolder = async (id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return fail('a folder needs a name');
    const parent = folders().find((f) => f.id === id)?.parentId ?? null;
    const taken = folderNameError(folders(), trimmed, parent, id);
    if (taken) return fail(taken);
    if (!(await sql.renameFolder(db, id, trimmed))) return fail('that folder no longer exists');
    await changed();
  };

  /** Deletes a folder and everything inside it; the caller has asked first. */
  const removeFolder = async (id: string) => {
    const doomed = new Set(subtree(folders(), id).map((f) => f.id));
    const open = board();
    const openIn = open ? await sql.boardFolder(db, open.id) : null;
    if (openIn !== null && doomed.has(openIn)) await close();
    const current = folder();
    if (current !== null && doomed.has(current)) setFolder(folders().find((f) => f.id === id)?.parentId ?? null);
    await sql.deleteFolder(db, id);
    await changed();
  };

  /** Copies a folder with everything in it, beside the original. Returns the copy's id. */
  const duplicateFolder = async (id: string) => {
    await flush();
    await refreshBoards();
    const plan = planFolderCopy(folders(), boards(), id);
    if (!plan) return fail('that folder no longer exists');
    await sql.copyInto(db, plan);
    await changed();
    return plan.folders[0].id;
  };

  /** Copies a board beside itself. Returns the copy's id. */
  const duplicateBoard = async (id: string) => {
    await flush();
    await refreshBoards();
    const source = boards().find((b) => b.id === id);
    if (!source) return fail(`board ${id} no longer exists`);
    const copy = newId(source.name, new Set(boards().map((b) => b.id)));
    const taken = new Set(boardsIn(boards(), source.folderId).map((b) => b.name));
    const name = copyName(source.name, taken);
    await sql.copyInto(db, { folders: [], boards: [{ from: id, id: copy, name, folderId: source.folderId }] });
    await changed();
    return copy;
  };

  /** Moves a folder, with everything in it, into another; null makes it a project. */
  const moveFolder = async (id: string, parentId: string | null) => {
    if (!folderDestinations(folders(), id).some((d) => d.id === parentId)) return fail('that folder cannot be moved there');
    const name = folders().find((f) => f.id === id)?.name ?? '';
    const taken = folderNameError(folders(), name, parentId, id);
    if (taken) return fail(taken);
    await sql.moveFolder(db, id, parentId);
    await changed();
  };

  const moveBoard = async (boardId: string, folderId: string) => {
    if (!folders().some((f) => f.id === folderId)) return fail('that folder no longer exists');
    if (!(await sql.moveBoard(db, boardId, folderId))) return fail(`board ${boardId} no longer exists`);
    if (board()?.id === boardId) setFolder(folderId);
    await changed();
  };

  return {
    folders, folder, refresh, folderFor, followBoard,
    openFolder, createFolder, renameFolder, removeFolder, duplicateFolder, duplicateBoard, moveFolder, moveBoard,
  };
}
