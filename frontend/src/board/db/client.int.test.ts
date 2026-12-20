import { afterEach, describe, expect, it } from 'vitest';
import { base64ToBlob, blobToBase64, dumpBoardDb, openBoardDb, type BoardDb } from './client';
import { latestVersion, migrate } from './migrations';

const open: BoardDb[] = [];
async function fresh(snapshot?: Blob) {
  const db = await openBoardDb(snapshot);
  open.push(db);
  return db;
}
afterEach(async () => {
  while (open.length) await open.pop()!.close();
});

describe('migrations', () => {
  it('migrates an empty database to the latest version', async () => {
    const db = await fresh();
    const { rows } = await db.query<{ v: number }>('SELECT max(version) AS v FROM schema_version');
    expect(rows[0].v).toBe(latestVersion);
  });

  it('is idempotent', async () => {
    const db = await fresh();
    await expect(migrate(db)).resolves.toBe(latestVersion);
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM schema_version');
    expect(rows[0].n).toBe(latestVersion);
  });

  it('refuses a database newer than this build', async () => {
    const db = await fresh();
    await db.query('INSERT INTO schema_version (version) VALUES ($1)', [latestVersion + 1]);
    await expect(migrate(db)).rejects.toThrow(/understands up to/);
  });

  const tables = ['boards', 'elements', 'relations', 'workflows', 'transforms', 'runs'];
  it.each(tables)('creates table %s', async (table) => {
    const db = await fresh();
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
      [table],
    );
    expect(rows[0].n).toBe(1);
  });

  const scopeCases: { name: string; sql: string; ok: boolean }[] = [
    { name: 'board scope, no target', sql: `('b','t','board',NULL,NULL,NULL,0)`, ok: true },
    { name: 'element scope with element', sql: `('b','t','element','e',NULL,NULL,0)`, ok: true },
    { name: 'element scope without element', sql: `('b','t','element',NULL,NULL,NULL,0)`, ok: false },
    { name: 'board scope with element', sql: `('b','t','board','e',NULL,NULL,0)`, ok: false },
    { name: 'unknown scope', sql: `('b','t','galaxy',NULL,NULL,NULL,0)`, ok: false },
  ];
  it.each(scopeCases)('transform scope check: $name', async ({ sql, ok }) => {
    const db = await fresh();
    await db.exec(`INSERT INTO boards (id,name) VALUES ('b','B');
      INSERT INTO elements (board_id,id,level,name,ord) VALUES ('b','e','context','E',0);`);
    const insert = db.exec(
      `INSERT INTO transforms (board_id,id,scope_kind,element_id,relation_id,workflow_id,position) VALUES ${sql}`,
    );
    if (ok) await expect(insert).resolves.toBeDefined();
    else await expect(insert).rejects.toThrow();
  });
});

describe('snapshot', () => {
  it('survives dump → base64 → restore', async () => {
    const db = await fresh();
    await db.exec(`INSERT INTO boards (id,name) VALUES ('b1','Kept')`);
    const b64 = await blobToBase64(await dumpBoardDb(db));
    expect(b64.length).toBeGreaterThan(0);

    const restored = await fresh(base64ToBlob(b64));
    const { rows } = await restored.query<{ name: string }>(`SELECT name FROM boards WHERE id = 'b1'`);
    expect(rows).toEqual([{ name: 'Kept' }]);
  });

  const roundTrips: { name: string; bytes: number[] }[] = [
    { name: 'empty', bytes: [] },
    { name: 'binary', bytes: [0, 1, 127, 128, 255] },
    { name: 'large (chunk boundary)', bytes: Array.from({ length: 0x8000 * 2 + 3 }, (_, i) => i % 256) },
  ];
  it.each(roundTrips)('base64 round trip: $name', async ({ bytes }) => {
    const b64 = await blobToBase64(new Blob([new Uint8Array(bytes)]));
    const back = new Uint8Array(await base64ToBlob(b64).arrayBuffer());
    expect(Array.from(back)).toEqual(bytes);
  });
});
