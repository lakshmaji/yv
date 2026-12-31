import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { bootBoard } from './bootstrap';
import type { BoardHost } from './ports';
import { blobToBase64, dumpBoardDb, openBoardDb } from './db/client';
import { latestVersion } from './db/migrations';
import { flushBeforeQuit } from '../lib/quitFlush';
import type { BoardStore } from './store';

// Boots the Board tab against real PGlite and a fake Go that keeps one file
// "on disk", to pin when it is written, and what a session that could not open
// that file may do to it.

interface Disk {
  file: string;
  aside: string | null;
  calls: string[];
}

function fakeGo(disk: Disk): BoardHost {
  return {
    LoadBoardSnapshot: async () => ({ data: disk.file }),
    SaveBoardSnapshot: async (b64) => {
      disk.calls.push('save');
      disk.file = b64;
      return 'ok';
    },
    SetAsideBoardSnapshot: async () => {
      disk.calls.push('setAside');
      disk.aside = disk.file;
      disk.file = '';
      return 'kept as board.pgdata.tar.gz.corrupt-1';
    },
    ImportBoard: async () => ({}),
    ExportBoard: async () => '',
    ListBoardComponents: async () => [],
    SaveBoardComponent: async () => '',
    DeleteBoardComponent: async () => '',
    PickBoardComponentIcon: async () => ({}),
  };
}

/** A snapshot holding one board, at schema version `version`. */
async function snapshotAt(version: number): Promise<string> {
  const db = await openBoardDb();
  await db.query(`INSERT INTO boards (id, name) VALUES ('theirs', 'Theirs')`);
  if (version > latestVersion) await db.query('INSERT INTO schema_version (version) VALUES ($1)', [version]);
  const b64 = await blobToBase64(await dumpBoardDb(db));
  await db.close();
  return b64;
}

let current: string;
let newer: string;
beforeAll(async () => {
  current = await snapshotAt(latestVersion);
  newer = await snapshotAt(latestVersion + 1);
});

let store: BoardStore | undefined;
afterEach(() => {
  store?.dispose();
  store = undefined;
});

describe('bootBoard and the snapshot it could not open', () => {
  const cases: {
    name: string;
    snapshot: () => string;
    boards: string[];
    calls: string[];
    keptAside: boolean;
    notice: RegExp;
  }[] = [
    {
      name: 'a readable snapshot is saved over in place',
      snapshot: () => current,
      boards: ['theirs'],
      calls: ['save', 'save'],
      keptAside: false,
      notice: /^$/,
    },
    {
      name: 'a newer schema is moved aside once, before the first save, never replaced',
      snapshot: () => newer,
      boards: [],
      calls: ['setAside', 'save', 'save'],
      keptAside: true,
      notice: /kept as board\.pgdata\.tar\.gz\.corrupt-1/,
    },
  ];

  it.each(cases)('$name', async ({ snapshot, boards, calls, keptAside, notice }) => {
    const original = snapshot();
    const disk: Disk = { file: original, aside: null, calls: [] };
    store = await bootBoard(fakeGo(disk));
    expect(store.boards().map((b) => b.id)).toEqual(boards);

    await store.create('Mine');
    await store.flush();
    await store.create('Mine too');
    await store.flush();

    expect(disk.calls).toEqual(calls);
    expect(disk.aside === original).toBe(keptAside);
    expect(store.notice()?.text ?? '').toMatch(notice);
  });

  it('saves nothing when the snapshot cannot be moved aside', async () => {
    const disk: Disk = { file: newer, aside: null, calls: [] };
    const go = fakeGo(disk);
    go.SetAsideBoardSnapshot = async () => {
      throw new Error('permission denied');
    };
    store = await bootBoard(go);
    await store.create('Mine');
    await store.flush();

    expect(disk.calls).toEqual([]);
    expect(disk.file).toBe(newer);
    expect(store.notice()?.text).toBe('could not save boards to disk: permission denied');
  });
});

describe('bootBoard and quitting', () => {
  // Edits are written after a pause, which quitting does not wait for.
  it('writes an edit still waiting when the app is quitting', async () => {
    const disk: Disk = { file: current, aside: null, calls: [] };
    store = await bootBoard(fakeGo(disk));
    await store.open('theirs');
    expect(store.edit({ type: 'renameBoard', name: 'Renamed' })).toBe(true);
    expect(disk.calls).toEqual([]);
    await flushBeforeQuit();
    expect(disk.calls).toEqual(['save']);
    expect(disk.file).not.toBe(current);
  });
});
