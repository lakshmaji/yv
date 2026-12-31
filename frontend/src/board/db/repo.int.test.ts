import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Board } from '../../types';
import { dumpBoardDb, openBoardDb, type BoardDb } from './client';
import {
  ancestorIds, boardExists, deleteBoard, deleteRun, insertBoard, listBoards, listRuns,
  renameBoard, deleteDesign, listDesigns, loadDesign, renameDesign, saveDesign,
  catalogUsage, loadBoard, loadRun, parentFirst, saveBoard, saveRun,
} from './repo';
import { applyEdit, type EditOp } from '../model/edits';
import type { Trace } from '../sim/trace';

function board(): Board {
  return {
    id: 'shop',
    name: 'Shop',
    description: 'demo',
    version: 1,
    layout: 'layered-tb',
    edgeStyle: 'orthogonal',
    edgeColors: 'plain',
    fillComponents: true,
    elements: [
      // Child listed before its parent on purpose: insert must reorder.
      { id: 'pod', parentId: 'eks', level: 'component', name: 'Pod', catalogId: 'aws.eks-pod', x: 10, y: 20, w: 180, h: 90, birdsEye: { x: 40, y: 8 }, fill: '#ffec99', stroke: '#e03131' },
      { id: 'eks', parentId: 'sys', level: 'container', name: 'EKS', catalogId: 'aws.eks',
        transforms: [{ id: 'e1', name: 'trace', ops: [{ op: 'setHeader', args: { name: 'x-trace', value: '1' } }] }] },
      { id: 'sys', level: 'context', name: 'Shop', props: { team: 'core' } },
      { id: 'db', level: 'context', name: 'DB', catalogId: 'aws.rds', fill: 'transparent', corners: 'sharp' },
    ],
    relations: [
      { id: 'r1', from: 'pod', to: 'db', protocol: 'sql', label: 'reads', group: 'db.readers', color: '#d29922', route: { from: { side: 'right', at: 0.25 }, via: [{ x: -35, y: 20 }, { x: 10, y: 20 }] },
        transforms: [{ id: 'r1t', when: 'meta.cacheHit', ops: [{ op: 'skip' }] }] },
      { id: 'r2', from: 'sys', to: 'db', mode: 'async', strokeWidth: 'extra', strokeStyle: 'dotted', edgeStyle: 'curved', startHead: 'bar', endHead: 'arrow' },
    ],
    transforms: [{ id: 'b1', disabled: true, script: 'return packet' }],
    workflows: [{
      id: 'w1', name: 'Checkout', entry: 'sys', seed: 7,
      request: { kind: 'request', protocol: 'http', headers: { host: 'x' }, body: { sku: 1 } },
      transforms: [{ id: 'w1t', ops: [{ op: 'log', args: { message: 'hi' } }] }],
    }],
  };
}

function trace(frames = 3): Trace {
  return {
    workflowId: 'w1', seed: 7, lanes: [{ id: 0, origin: 'sys', kind: 'request' }],
    outcome: { status: 200, durationMs: 12 },
    frames: Array.from({ length: frames }, (_, i) => ({
      index: i, t: i, lane: 0, kind: 'arrive' as const, at: 'sys', packet: { id: 'p', lane: 0 },
    })),
  };
}

let db: BoardDb;
beforeEach(async () => { db = await openBoardDb(); });
afterEach(async () => { await db.close(); });

describe('parentFirst', () => {
  const cases: { name: string; ids: [string, string?][]; want: string[] }[] = [
    { name: 'already ordered', ids: [['a'], ['b', 'a']], want: ['a', 'b'] },
    { name: 'child first', ids: [['b', 'a'], ['a']], want: ['a', 'b'] },
    { name: 'deep reversed', ids: [['c', 'b'], ['b', 'a'], ['a']], want: ['a', 'b', 'c'] },
    { name: 'dangling parent kept', ids: [['x', 'ghost']], want: ['x'] },
  ];
  it.each(cases)('$name', ({ ids, want }) => {
    const els = ids.map(([id, parentId]) => ({ id, parentId, level: 'context' as const, name: id }));
    expect(parentFirst(els).map((e) => e.id)).toEqual(want);
  });
  it('rejects a cycle', () => {
    expect(() => parentFirst([
      { id: 'a', parentId: 'b', level: 'context', name: 'a' },
      { id: 'b', parentId: 'a', level: 'context', name: 'b' },
    ])).toThrow(/cycle/);
  });
});

describe('repo', () => {
  it('round-trips a board through insert and load', async () => {
    await insertBoard(db, board());
    expect(await loadBoard(db, 'shop')).toEqual(board());
  });

  it('returns null for a missing board', async () => {
    expect(await loadBoard(db, 'nope')).toBeNull();
  });

  it('refuses to insert over an existing board', async () => {
    await insertBoard(db, board());
    await expect(insertBoard(db, board())).rejects.toThrow();
    expect(await loadBoard(db, 'shop')).toEqual(board());
  });

  it('saveBoard replaces contents and creates when missing', async () => {
    await saveBoard(db, board());
    const edited = board();
    edited.name = 'Shop v2';
    edited.elements = edited.elements.filter((e) => e.id !== 'db');
    edited.relations = [];
    await saveBoard(db, edited);
    expect(await loadBoard(db, 'shop')).toEqual(edited);
  });

  it('a failed save leaves the previous board intact', async () => {
    await saveBoard(db, board());
    const bad = board();
    bad.relations.push({ id: 'r3', from: 'pod', to: 'ghost' });
    await expect(saveBoard(db, bad)).rejects.toThrow();
    expect(await loadBoard(db, 'shop')).toEqual(board());
  });

  const styles: { name: string; style?: 'card' | 'icon'; stored: string }[] = [
    { name: 'no style is stored as card and read back as absent', stored: 'card' },
    { name: 'icon round-trips', style: 'icon', stored: 'icon' },
    { name: 'explicit card reads back as absent', style: 'card', stored: 'card' },
  ];
  it.each(styles)('node style: $name', async ({ style, stored }) => {
    const b = { ...board(), nodeStyle: style };
    await insertBoard(db, b);
    const { rows } = await db.query<{ node_style: string }>(`SELECT node_style FROM boards WHERE id = 'shop'`);
    expect(rows[0].node_style).toBe(stored);
    expect((await loadBoard(db, 'shop'))!.nodeStyle).toBe(style === 'icon' ? 'icon' : undefined);
    await saveBoard(db, { ...b, nodeStyle: style === 'icon' ? undefined : 'icon' });
    expect((await loadBoard(db, 'shop'))!.nodeStyle).toBe(style === 'icon' ? undefined : 'icon');
  });

  const fills: { name: string; fillComponents?: boolean }[] = [
    { name: 'never chosen' },
    { name: 'on', fillComponents: true },
    { name: 'off', fillComponents: false },
  ];
  it.each(fills)('fill colour round-trips: $name', async ({ fillComponents }) => {
    await saveBoard(db, { ...board(), fillComponents });
    expect((await loadBoard(db, 'shop'))!.fillComponents).toBe(fillComponents);
  });

  it('renames a board without touching its contents', async () => {
    await insertBoard(db, board());
    expect(await renameBoard(db, 'shop', 'Storefront')).toBe(true);
    const got = await loadBoard(db, 'shop');
    expect(got).toEqual({ ...board(), name: 'Storefront' });
    expect(await renameBoard(db, 'nope', 'X')).toBe(false);
  });

  it('lists boards with element counts', async () => {
    await insertBoard(db, board());
    await insertBoard(db, { id: 'empty', name: 'Empty', version: 1, elements: [], relations: [] });
    const list = await listBoards(db);
    expect(list.map((b) => [b.id, b.elementCount]).sort()).toEqual([['empty', 0], ['shop', 4]]);
    expect(await boardExists(db, 'shop')).toBe(true);
    expect(await boardExists(db, 'nope')).toBe(false);
  });

  it('deleting a board cascades to every table', async () => {
    await insertBoard(db, board());
    await saveRun(db, 'shop', { id: 'run1', workflowId: 'w1', trace: trace() });
    await deleteBoard(db, 'shop');
    for (const t of ['elements', 'relations', 'workflows', 'transforms', 'runs']) {
      const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`);
      expect(rows[0].n, t).toBe(0);
    }
  });

  const cascadeCases: { name: string; sql: string; gone: Record<string, number> }[] = [
    { name: 'deleting a parent removes its subtree and their relations',
      sql: `DELETE FROM elements WHERE board_id='shop' AND id='sys'`,
      gone: { elements: 3, relations: 2, workflows: 1 } },
    { name: 'deleting a relation removes its transforms',
      sql: `DELETE FROM relations WHERE board_id='shop' AND id='r1'`,
      gone: { relations: 1, transforms: 1 } },
  ];
  it.each(cascadeCases)('$name', async ({ sql, gone }) => {
    await insertBoard(db, board());
    const count = async (t: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n;
    const before: Record<string, number> = {};
    for (const t of Object.keys(gone)) before[t] = await count(t);
    await db.exec(sql);
    for (const [t, n] of Object.entries(gone)) expect(before[t] - (await count(t)), t).toBe(n);
  });

  const ancestorCases = [
    { id: 'pod', want: ['eks', 'sys'] },
    { id: 'eks', want: ['sys'] },
    { id: 'sys', want: [] },
    { id: 'ghost', want: [] },
  ];
  it.each(ancestorCases)('ancestors of $id', async ({ id, want }) => {
    await insertBoard(db, board());
    expect(await ancestorIds(db, 'shop', id)).toEqual(want);
  });
});

describe('runs', () => {
  it('saves, lists, loads and deletes runs', async () => {
    await insertBoard(db, board());
    await saveRun(db, 'shop', { id: 'a', workflowId: 'w1', seed: 7, trace: trace(3) });
    await saveRun(db, 'shop', { id: 'b', workflowId: 'w1', trace: trace(5) });
    const runs = await listRuns(db, 'shop', 'w1');
    expect(runs.map((r) => [r.id, r.frames, r.seed]).sort()).toEqual([['a', 3, 7], ['b', 5, null]]);
    expect(await loadRun(db, 'shop', 'a')).toEqual(trace(3));
    await deleteRun(db, 'shop', 'a');
    expect(await loadRun(db, 'shop', 'a')).toBeNull();
  });

  it('runs survive saving an edit, and go with their workflow', async () => {
    await insertBoard(db, board());
    await saveRun(db, 'shop', { id: 'a', workflowId: 'w1', trace: trace() });
    const renamed = board();
    renamed.name = 'renamed';
    await saveBoard(db, renamed);
    expect(await loadRun(db, 'shop', 'a')).toEqual(trace());

    const noWorkflow = board();
    noWorkflow.workflows = undefined;
    await saveBoard(db, noWorkflow);
    expect(await loadRun(db, 'shop', 'a')).toBeNull();
  });
});

describe('component versions', () => {
  /** The board with a workflow inside EKS, then the given edits. */
  const edited = (...ops: EditOp[]) => {
    const b = board();
    b.workflows!.push({ id: 'w2', name: 'Inside', entry: 'pod', request: {} });
    return ops.reduce(applyEdit, b);
  };

  it('are stored with their box and read back as they were', async () => {
    const b = edited(
      { type: 'newVersion', id: 'eks' },
      { type: 'deleteElement', id: 'pod' },
      { type: 'renameVersion', id: 'eks', name: 'no pods' },
    );
    await insertBoard(db, b);
    const got = await loadBoard(db, 'shop');
    expect(got).toEqual(b);
    const eks = got!.elements.find((e) => e.id === 'eks')!;
    expect(eks.versionName).toBe('no pods');
    expect(eks.versions?.map((v) => v.name)).toEqual(['version 1', 'no pods']);
    expect(eks.versions![0].elements).toMatchObject([{ id: 'pod', fill: '#ffec99', birdsEye: { x: 40, y: 8 } }]);
  });

  it('keep the runs of a stored workflow until no version holds it', async () => {
    await insertBoard(db, edited());
    await saveRun(db, 'shop', { id: 'a', workflowId: 'w2', trace: trace() });
    const two = edited({ type: 'newVersion', id: 'eks' }, { type: 'deleteWorkflow', id: 'w2' });
    await saveBoard(db, two);
    expect(await loadRun(db, 'shop', 'a')).toEqual(trace());

    // Deleting version 1 takes the only copy of the workflow with it.
    const one = [{ type: 'switchVersion', id: 'eks', name: 'version 1' }, { type: 'deleteVersion', id: 'eks' }] as const;
    await saveBoard(db, one.reduce(applyEdit, two));
    expect(await loadRun(db, 'shop', 'a')).toBeNull();
  });

  const usage: { name: string; ops: EditOp[]; want: number }[] = [
    { name: 'a box in the drawn version', ops: [], want: 1 },
    { name: 'a box in two versions, once', ops: [{ type: 'newVersion', id: 'eks' }], want: 1 },
    { name: 'a box only a stored version has', ops: [{ type: 'newVersion', id: 'eks' }, { type: 'deleteElement', id: 'pod' }], want: 1 },
    { name: 'no box once it is gone', ops: [{ type: 'deleteElement', id: 'pod' }], want: 0 },
  ];
  it.each(usage)('counts $name as using its component', async ({ ops, want }) => {
    await insertBoard(db, edited(...ops));
    const rows = await catalogUsage(db, 'aws.eks-pod');
    expect(rows).toEqual(want ? [{ boardId: 'shop', name: 'Shop', count: want }] : []);
  });
});

describe('designs', () => {
  let db: BoardDb;
  beforeEach(async () => {
    db = await openBoardDb();
  });
  afterEach(async () => {
    await db.close();
  });

  const logo = {
    id: 'logo',
    name: 'Logo',
    doc: { v: 1 as const, background: '#112233', items: [
      { kind: 'stroke' as const, id: 's1', points: [1, 2, 30, 40], color: '#ffffff', width: 6 },
      { kind: 'text' as const, id: 't1', x: 10, y: 100, text: 'yv', size: 40, color: '#ff8800', bold: true },
    ] },
  };

  it('saves, loads and lists a design exactly', async () => {
    await saveDesign(db, logo);
    const got = await loadDesign(db, 'logo');
    expect(got).toMatchObject({ id: 'logo', name: 'Logo', doc: logo.doc });
    expect(got!.updatedAt).toMatch(/^\d{4}-/);
    expect((await listDesigns(db)).map((d) => d.id)).toEqual(['logo']);
  });

  it('a second save replaces the first and moves it to the top', async () => {
    await saveDesign(db, logo);
    await saveDesign(db, { id: 'other', name: 'Other', doc: { v: 1, items: [] } });
    await saveDesign(db, { ...logo, doc: { v: 1, items: [] } });
    expect((await loadDesign(db, 'logo'))!.doc.items).toEqual([]);
    expect((await listDesigns(db)).map((d) => d.id)).toEqual(['logo', 'other']);
  });

  const cleaning: { name: string; input: { name: string; doc: unknown }; check: (d: Awaited<ReturnType<typeof loadDesign>>) => void }[] = [
    { name: 'a blank name gets a default', input: { name: '  ', doc: { items: [] } }, check: (d) => expect(d!.name).toBe('Untitled design') },
    { name: 'a hostile colour is stored as black', input: { name: 'x', doc: { items: [{ kind: 'stroke', id: 'a', points: [0, 0], color: 'url(x)', width: 2 }] } }, check: (d) => expect(d!.doc.items[0]).toMatchObject({ color: '#000000' }) },
    { name: 'unknown items are not stored', input: { name: 'x', doc: { items: [{ kind: 'image', href: 'http://evil' }] } }, check: (d) => expect(d!.doc.items).toEqual([]) },
  ];
  it.each(cleaning)('sanitises on save: $name', async ({ input, check }) => {
    await saveDesign(db, { id: 'd', ...input } as Parameters<typeof saveDesign>[1]);
    check(await loadDesign(db, 'd'));
  });

  it('sanitises on load what was written around the repo', async () => {
    await db.query(`INSERT INTO designs (id, name, doc) VALUES ('raw', 'Raw', $1)`, [JSON.stringify({ items: [{ kind: 'text', id: 't', text: 'x'.repeat(500), x: 1e9, y: 0, size: 12, color: '#000' }] })]);
    const d = (await loadDesign(db, 'raw'))!;
    expect(d.doc.items[0]).toMatchObject({ x: 256 });
    expect((d.doc.items[0] as { text: string }).text.length).toBe(64);
  });

  const ops: { name: string; run: () => Promise<unknown>; want: string[] }[] = [
    { name: 'rename', run: () => renameDesign(db, 'logo', 'Brand mark'), want: ['Brand mark'] },
    { name: 'rename a missing one changes nothing', run: () => renameDesign(db, 'ghost', 'x'), want: ['Logo'] },
    { name: 'delete', run: () => deleteDesign(db, 'logo'), want: [] },
    { name: 'delete a missing one is fine', run: () => deleteDesign(db, 'ghost'), want: ['Logo'] },
  ];
  it.each(ops)('$name', async ({ run, want }) => {
    await saveDesign(db, logo);
    await run();
    expect((await listDesigns(db)).map((d) => d.name)).toEqual(want);
  });

  it('survives a snapshot round trip', async () => {
    await saveDesign(db, logo);
    const snap = await dumpBoardDb(db);
    const again = await openBoardDb(snap);
    expect((await loadDesign(again, 'logo'))!.doc).toEqual(logo.doc);
    await again.close();
  });
});
