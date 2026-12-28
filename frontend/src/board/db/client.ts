// Opens the board database and converts it to and from the snapshot Go
// stores. PGlite runs in memory; durability is the snapshot (see
// internal/board/snapshot.go for why it is not IndexedDB).
import { PGlite, type PGliteOptions } from '@electric-sql/pglite';
import { gzip } from './gzip';
import { migrate } from './migrations';

export type BoardDb = PGlite;

// The snapshot is the whole data directory, so its write-ahead log is kept
// small: 1MB segments rather than 16MB, and little more than recovery needs.
// The settings are stored in the directory, so a restored one brings its own;
// forced onto one made with 16MB segments they would stop it opening.
const NEW_DATABASE: PGliteOptions = {
  initDbStartParams: ['--wal-segsize=1'],
  postgresqlconf: ['wal_level = minimal', 'max_wal_senders = 0', 'min_wal_size = 2MB', 'max_wal_size = 8MB'],
};

/** Opens a database, restored from a gzip'd tar if given, and migrates it. */
export async function openBoardDb(snapshot?: Blob): Promise<BoardDb> {
  const db = await PGlite.create(snapshot ? { loadDataDir: snapshot } : NEW_DATABASE);
  await migrate(db);
  return db;
}

/**
 * Dumps the data directory as gzip'd tar. PGlite would compress it in one go;
 * see gzip.ts for why it is done here instead.
 */
export async function dumpBoardDb(db: BoardDb): Promise<Blob> {
  // Saving replaces rows, and PGlite runs no autovacuum or checkpointer:
  // without these the snapshot grows with every edit.
  await db.exec('VACUUM');
  await db.exec('CHECKPOINT');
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
