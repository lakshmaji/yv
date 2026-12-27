// The folders boards are filed in; one with no parent is a project. A board's
// own contents are repo.ts's.
import type { PGliteInterface, Transaction } from '@electric-sql/pglite';
import { loadBoard, writeBoard } from './repo';

type Tx = PGliteInterface | Transaction;

export interface Folder {
  id: string;
  /** Null for a project. */
  parentId: string | null;
  name: string;
}

/** Folders to create, parents first, and the boards to copy into them. */
export interface CopyPlan {
  folders: Folder[];
  boards: { from: string; id: string; name: string; folderId: string | null }[];
}

export async function listFolders(db: Tx): Promise<Folder[]> {
  const { rows } = await db.query<{ id: string; parent_id: string | null; name: string }>(
    `SELECT id, parent_id, name FROM folders ORDER BY name, created_at, id`,
  );
  return rows.map((r) => ({ id: r.id, parentId: r.parent_id, name: r.name }));
}

export async function insertFolder(db: Tx, f: Folder): Promise<void> {
  await db.query(`INSERT INTO folders (id, parent_id, name) VALUES ($1, $2, $3)`, [f.id, f.parentId, f.name]);
}

/** False when the folder does not exist. */
export async function renameFolder(db: Tx, id: string, name: string): Promise<boolean> {
  const { affectedRows } = await db.query(`UPDATE folders SET name = $2, updated_at = now() WHERE id = $1`, [id, name]);
  return (affectedRows ?? 0) > 0;
}

/** Files a folder in another; null makes it a project. The caller rules out a
 *  folder's own subtree, which would cut the two loose from every project. */
export async function moveFolder(db: Tx, id: string, parentId: string | null): Promise<void> {
  await db.query(`UPDATE folders SET parent_id = $2, updated_at = now() WHERE id = $1`, [id, parentId]);
}

/** Deletes a folder with every folder and board inside it. */
export async function deleteFolder(db: Tx, id: string): Promise<void> {
  await db.query(`DELETE FROM folders WHERE id = $1`, [id]);
}

/** The folder a board is filed in; null at home, or if there is no such board. */
export async function boardFolder(db: Tx, boardId: string): Promise<string | null> {
  const { rows } = await db.query<{ folder_id: string | null }>(`SELECT folder_id FROM boards WHERE id = $1`, [boardId]);
  return rows[0]?.folder_id ?? null;
}

/** False when the board does not exist. */
export async function moveBoard(db: Tx, boardId: string, folderId: string): Promise<boolean> {
  const { affectedRows } = await db.query(`UPDATE boards SET folder_id = $2 WHERE id = $1`, [boardId, folderId]);
  return (affectedRows ?? 0) > 0;
}

/** Makes every folder and board copy in one transaction, so a failure leaves none. */
export async function copyInto(db: PGliteInterface, plan: CopyPlan): Promise<void> {
  await db.transaction(async (tx) => {
    for (const f of plan.folders) await insertFolder(tx, f);
    for (const c of plan.boards) {
      const b = await loadBoard(tx, c.from);
      if (b) await writeBoard(tx, { ...b, id: c.id, name: c.name }, c.folderId);
    }
  });
}
