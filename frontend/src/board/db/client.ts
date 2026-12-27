// Opens the board database and converts it to and from the snapshot Go
// stores. PGlite runs in memory; durability is the snapshot (see
// internal/board/snapshot.go for why it is not IndexedDB).
import { PGlite } from '@electric-sql/pglite';
import { gzip } from './gzip';
import { migrate } from './migrations';

export type BoardDb = PGlite;

/** Opens a database, restored from a gzip'd tar if given, and migrates it. */
export async function openBoardDb(snapshot?: Blob): Promise<BoardDb> {
  const db = await PGlite.create(snapshot ? { loadDataDir: snapshot } : {});
  await migrate(db);
  return db;
}

/**
 * Dumps the data directory as gzip'd tar. PGlite would compress it in one go;
 * see gzip.ts for why it is done here instead.
 */
export async function dumpBoardDb(db: BoardDb): Promise<Blob> {
  const tar = await db.dumpDataDir('none');
  return gzip(new Uint8Array(await tar.arrayBuffer()));
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // Chunked: String.fromCharCode(...bytes) overflows the argument limit on
  // a multi-megabyte data directory.
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBlob(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'application/x-gzip' });
}
