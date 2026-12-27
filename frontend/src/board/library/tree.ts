// The folder tree, worked out from the flat lists of folders and boards.
import type { CopyPlan, Folder } from '../db/folders';
import { newId } from '../model/ids';
import { MAX_FIELD } from '../model/limits';

/** What the tree needs of a board. */
export interface Filed {
  id: string;
  name: string;
  folderId: string | null;
}

export const childFolders = (folders: readonly Folder[], parentId: string | null): Folder[] =>
  folders.filter((f) => f.parentId === parentId);

export const boardsIn = <B extends Filed>(boards: readonly B[], folderId: string | null): B[] =>
  boards.filter((b) => b.folderId === folderId);

/** From the project down to folder id; empty for home or a folder that is gone. */
export function folderPath(folders: readonly Folder[], id: string | null): Folder[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: Folder[] = [];
  const seen = new Set<string>();
  for (let f = id === null ? undefined : byId.get(id); f && !seen.has(f.id); f = f.parentId === null ? undefined : byId.get(f.parentId)) {
    seen.add(f.id);
    path.unshift(f);
  }
  return path;
}

/** Folder id and every folder inside it, each after its parent. */
export function subtree(folders: readonly Folder[], id: string): Folder[] {
  const top = folders.find((f) => f.id === id);
  if (!top) return [];
  const out = [top];
  const seen = new Set([id]);
  // The list grows as it is walked: each child is visited after its parent.
  for (let i = 0; i < out.length; i++) {
    for (const f of childFolders(folders, out[i].id)) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      out.push(f);
    }
  }
  return out;
}

/** What deleting folder id takes with it, besides itself. */
export function contentsOf(folders: readonly Folder[], boards: readonly Filed[], id: string): { folders: number; boards: number } {
  const inside = new Set(subtree(folders, id).map((f) => f.id));
  return {
    folders: Math.max(0, inside.size - 1),
    boards: boards.filter((b) => b.folderId !== null && inside.has(b.folderId)).length,
  };
}

/** "2 folders and 1 board"; "nothing" when there is neither. */
export function contentsLabel({ folders, boards }: { folders: number; boards: number }): string {
  const count = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : '');
  return [count(folders, 'folder'), count(boards, 'board')].filter(Boolean).join(' and ') || 'nothing';
}

/** Every folder a board filed in `from` could move to, by its path. */
export function destinations(folders: readonly Folder[], from: string | null): { id: string; label: string }[] {
  return folders
    .filter((f) => f.id !== from)
    .map((f) => ({ id: f.id, label: folderPath(folders, f.id).map((p) => p.name).join(' › ') }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Where folder id could move: any folder that is neither inside it nor already
 * holding it, and for a folder in another, home (null) as a project of its own.
 */
export function folderDestinations(folders: readonly Folder[], id: string): { id: string | null; label: string }[] {
  const self = folders.find((f) => f.id === id);
  if (!self) return [];
  const inside = new Set(subtree(folders, id).map((f) => f.id));
  const others = destinations(folders.filter((f) => !inside.has(f.id)), self.parentId);
  return self.parentId === null ? others : [{ id: null, label: 'Projects (as its own project)' }, ...others];
}

/** name, or name numbered from 2 until it is not taken. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  let next = name;
  for (let n = 2; taken.has(next); n++) next = `${name} ${n}`;
  return next;
}

/** What a copy of `of` is called: short enough, numbered, to stay what a board file holds. */
export const copyName = (of: string, taken: ReadonlySet<string>): string =>
  freeName(`${[...of].slice(0, MAX_FIELD - 12).join('')} (copy)`, taken);

/** The names of the folders directly inside parentId. */
export const folderNames = (folders: readonly Folder[], parentId: string | null): Set<string> =>
  new Set(childFolders(folders, parentId).map((f) => f.name));

/**
 * What copying folder id makes: every folder and board in it under a new id,
 * the top one named as a copy beside the original. Null if it is gone.
 */
export function planFolderCopy(
  folders: readonly Folder[],
  boards: readonly Filed[],
  id: string,
  ids: (prefix: string, taken: ReadonlySet<string>) => string = newId,
): CopyPlan | null {
  const sources = subtree(folders, id);
  if (!sources.length) return null;
  const folderIds = new Set(folders.map((f) => f.id));
  const boardIds = new Set(boards.map((b) => b.id));
  const copies = new Map<string, string>();
  const plan: CopyPlan = { folders: [], boards: [] };
  for (const f of sources) {
    const copy = ids(f.name, folderIds);
    folderIds.add(copy);
    copies.set(f.id, copy);
    plan.folders.push(
      f.id === id
        ? { id: copy, parentId: f.parentId, name: copyName(f.name, folderNames(folders, f.parentId)) }
        : { id: copy, parentId: copies.get(f.parentId ?? '') ?? null, name: f.name },
    );
    for (const b of boardsIn(boards, f.id)) {
      const boardCopy = ids(b.name, boardIds);
      boardIds.add(boardCopy);
      plan.boards.push({ from: b.id, id: boardCopy, name: b.name, folderId: copy });
    }
  }
  return plan;
}
