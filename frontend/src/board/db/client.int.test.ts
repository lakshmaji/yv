import { afterEach, describe, expect, it } from 'vitest';
import { base64ToBlob, blobToBase64, dumpBoardDb, openBoardDb, type BoardDb } from './client';
import { PGlite } from '@electric-sql/pglite';
import { latestVersion, migrate, migrations } from './migrations';
import { insertBoard, saveBoard } from './repo';
import type { Board } from '../../types';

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

  it('upgrades a v1 database (the first release) without losing its boards', async () => {
    // Build exactly what the first release wrote: schema v1 and a board in it.
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    await db.exec(migrations.find((m) => m.version === 1)!.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('old', 'From v1')`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const { rows } = await db.query<{ name: string; node_style: string }>(`SELECT name, node_style FROM boards`);
    expect(rows).toEqual([{ name: 'From v1', node_style: 'card' }]);
    await db.close();
  });

  it('upgrades a v2 database, adding designs and keeping its boards', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 2)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1), (2)`);
    await db.query(`INSERT INTO boards (id, name, node_style) VALUES ('old', 'From v2', 'icon')`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const { rows } = await db.query<{ name: string; node_style: string }>(`SELECT name, node_style FROM boards`);
    expect(rows).toEqual([{ name: 'From v2', node_style: 'icon' }]);
    const { rows: d } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM designs`);
    expect(d[0].n).toBe(0);
    await db.close();
  });

  it('upgrades a v6 database, keeping a bent arrow as a route through its bend', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 6)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1), (2), (3), (4), (5), (6)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('b', 'B')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, ord) VALUES ('b', 'x', 'context', 'X', 0), ('b', 'y', 'context', 'Y', 1)`);
    await db.query(`INSERT INTO relations (board_id, id, from_id, to_id, bend_x, bend_y, ord) VALUES ('b', 'bent', 'x', 'y', -30, 45, 0)`);
    await db.query(`INSERT INTO relations (board_id, id, from_id, to_id, ord) VALUES ('b', 'plain', 'x', 'y', 1)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const { rows } = await db.query<{ id: string; route: unknown }>(`SELECT id, route FROM relations ORDER BY id`);
    expect(rows).toEqual([
      { id: 'bent', route: { via: [{ x: -30, y: 45 }] } },
      { id: 'plain', route: null },
    ]);
    await db.close();
  });

  it('upgrades a v7 database: boxes start with no colours, boards unfilled', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 7)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1), (2), (3), (4), (5), (6), (7)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('b', 'B')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, ord) VALUES ('b', 'x', 'context', 'X', 0)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const els = await db.query(`SELECT id, fill, stroke FROM elements`);
    expect(els.rows).toEqual([{ id: 'x', fill: null, stroke: null }]);
    const boards = await db.query(`SELECT fill_components FROM boards`);
    expect(boards.rows).toEqual([{ fill_components: null }]);
    await db.close();
  });

  it('upgrades a v15 database: a switch left off is unset, one turned on stays', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 15)) {
      await db.exec(m.sql);
      await db.query(`INSERT INTO schema_version (version) VALUES ($1)`, [m.version]);
    }
    await db.query(`INSERT INTO boards (id, name, fill_components) VALUES ('off', 'Off', false), ('on', 'On', true)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT id, fill_components FROM boards ORDER BY id`)).rows)
      .toEqual([{ id: 'off', fill_components: null }, { id: 'on', fill_components: true }]);
    await db.close();
  });

  it('upgrades a v8 database: per-level colours are dropped, boxes keep theirs', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 8)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1), (2), (3), (4), (5), (6), (7), (8)`);
    await db.query(`INSERT INTO boards (id, name, level_colors) VALUES ('b', 'B', '{"container":{"fill":"#abc"}}')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, fill, ord) VALUES ('b', 'x', 'context', 'X', '#ffec99', 0)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const els = await db.query(`SELECT id, fill FROM elements`);
    expect(els.rows).toEqual([{ id: 'x', fill: '#ffec99' }]);
    const cols = await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'boards' AND column_name = 'level_colors'`);
    expect(cols.rows).toEqual([]);
    await db.close();
  });

  it('upgrades a v9 database: the per-box flag goes, the board switch starts off', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 9)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) VALUES (1), (2), (3), (4), (5), (6), (7), (8), (9)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('b', 'B')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, filled, fill, ord) VALUES ('b', 'x', 'context', 'X', true, '#abc', 0)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT id, fill FROM elements`)).rows).toEqual([{ id: 'x', fill: '#abc' }]);
    expect((await db.query(`SELECT fill_components FROM boards`)).rows).toEqual([{ fill_components: null }]);
    const cols = await db.query(`SELECT 1 FROM information_schema.columns WHERE table_name = 'elements' AND column_name = 'filled'`);
    expect(cols.rows).toEqual([]);
    await db.close();
  });

  it('upgrades a v14 database: boxes start with no corners of their own', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 14)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) SELECT generate_series(1, 14)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('b', 'B')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, fill, ord) VALUES ('b', 'x', 'context', 'X', '#abc', 0)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT id, fill, corners FROM elements`)).rows).toEqual([{ id: 'x', fill: '#abc', corners: null }]);
    await db.close();
  });

  it('upgrades a v10 database: arrows start with no look of their own', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 10)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) SELECT generate_series(1, 10)`);
    await db.query(`INSERT INTO boards (id, name) VALUES ('b', 'B')`);
    await db.query(`INSERT INTO elements (board_id, id, level, name, ord) VALUES ('b', 'x', 'context', 'X', 0), ('b', 'y', 'context', 'Y', 1)`);
    await db.query(`INSERT INTO relations (board_id, id, from_id, to_id, color, ord) VALUES ('b', 'r', 'x', 'y', '#abc', 0)`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    const rows = await db.query(`SELECT id, color, stroke_width, stroke_style, edge_style, start_head, end_head FROM relations`);
    expect(rows.rows).toEqual([{ id: 'r', color: '#abc', stroke_width: null, stroke_style: null, edge_style: null, start_head: null, end_head: null }]);
    await db.close();
  });

  it('upgrades a v11 database: a board keeps its arrows and may draw them as buses', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 11)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) SELECT generate_series(1, 11)`);
    await db.query(`INSERT INTO boards (id, name, edge_style) VALUES ('b', 'B', 'curved')`);
    await expect(db.query(`UPDATE boards SET edge_style = 'bus'`)).rejects.toThrow();

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT edge_style FROM boards`)).rows).toEqual([{ edge_style: 'curved' }]);
    await db.query(`UPDATE boards SET edge_style = 'bus'`);
    expect((await db.query(`SELECT edge_style FROM boards`)).rows).toEqual([{ edge_style: 'bus' }]);
    await expect(db.query(`UPDATE boards SET edge_style = 'zigzag'`)).rejects.toThrow();
    await db.close();
  });

  const v12: { name: string; boards: string[]; folders: unknown[]; filed: unknown[] }[] = [
    {
      name: 'files every board in one project', boards: ['a', 'b'],
      folders: [{ id: 'my-boards', parent_id: null, name: 'My boards' }],
      filed: [{ id: 'a', folder_id: 'my-boards' }, { id: 'b', folder_id: 'my-boards' }],
    },
    { name: 'makes no project when there are no boards', boards: [], folders: [], filed: [] },
  ];
  it.each(v12)('upgrading a v12 database $name', async ({ boards, folders, filed }) => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 12)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) SELECT generate_series(1, 12)`);
    for (const id of boards) await db.query(`INSERT INTO boards (id, name) VALUES ($1, $1)`, [id]);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT id, parent_id, name FROM folders`)).rows).toEqual(folders);
    expect((await db.query(`SELECT id, folder_id FROM boards ORDER BY id`)).rows).toEqual(filed);
    await db.close();
  });

  it('upgrading a v13 database keeps the run of a workflow that leaves its table', async () => {
    const db = new PGlite();
    await db.exec(`CREATE TABLE schema_version (version integer NOT NULL)`);
    for (const m of migrations.filter((m) => m.version <= 13)) await db.exec(m.sql);
    await db.query(`INSERT INTO schema_version (version) SELECT generate_series(1, 13)`);
    await db.exec(`INSERT INTO boards (id, name) VALUES ('b', 'B');
      INSERT INTO elements (board_id, id, level, name, ord) VALUES ('b', 'e', 'context', 'E', 0);
      INSERT INTO workflows (board_id, id, name, entry_id, request, ord) VALUES ('b', 'w', 'W', 'e', '{}', 0);
      INSERT INTO runs (board_id, id, workflow_id, trace) VALUES ('b', 'r', 'w', '{}');`);

    await expect(migrate(db)).resolves.toBe(latestVersion);
    expect((await db.query(`SELECT name, version_name, versions FROM elements`)).rows)
      .toEqual([{ name: 'E', version_name: null, versions: null }]);
    await db.exec(`DELETE FROM workflows`);
    expect((await db.query(`SELECT id FROM runs`)).rows).toEqual([{ id: 'r' }]);
    await db.close();
  });

  it('versions are 1..n with no gaps', () => {
    expect(migrations.map((m) => m.version)).toEqual(migrations.map((_, i) => i + 1));
  });

  it('refuses a database newer than this build', async () => {
    const db = await fresh();
    await db.query('INSERT INTO schema_version (version) VALUES ($1)', [latestVersion + 1]);
    await expect(migrate(db)).rejects.toThrow(/understands up to/);
  });

  const tables = ['boards', 'elements', 'relations', 'workflows', 'transforms', 'runs', 'designs', 'folders'];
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

  it('opens a snapshot written before the database settings', async () => {
    const old = await PGlite.create();
    open.push(old);
    await migrate(old);
    await old.exec(`INSERT INTO boards (id,name) VALUES ('b1','Kept')`);
    const restored = await fresh(await old.dumpDataDir('gzip'));
    const { rows } = await restored.query<{ name: string }>('SELECT name FROM boards');
    expect(rows).toEqual([{ name: 'Kept' }]);
  });

  // Saving replaces every row, and PGlite never vacuums by itself.
  it('does not grow with editing', async () => {
    const db = await fresh();
    const board = {
      schemaVersion: 1, id: 'b', name: 'B', relations: [], workflows: [],
      elements: Array.from({ length: 100 }, (_, i) => ({ id: `e${i}`, level: 'container', name: `Box ${i}`, description: 'x'.repeat(200) })),
    } as unknown as Board;
    await insertBoard(db, board);
    for (let i = 1; i <= 100; i++) {
      await saveBoard(db, board);
      if (i % 10 === 0) await dumpBoardDb(db);
    }
    const { rows } = await db.query<{ table: number; log: number }>(
      `SELECT pg_total_relation_size('elements')::int AS table, (SELECT sum(size)::int FROM pg_ls_waldir()) AS log`);
    expect(rows[0].table).toBeLessThan(500_000);
    expect(rows[0].log).toBeLessThan(10_000_000);
  }, 30_000);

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
