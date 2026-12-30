import { describe, expect, it } from 'vitest';
import type { Board, BoardElement } from '../../types';
import { applyEdit, type EditOp } from './edits';
import { EditError } from './editError';
import { fixtureBoard } from './fixtures';
import { buildHierarchy, subtreeIds } from './hierarchy';
import { catalogUses, takenIds, versionNames } from './versions';

/** fixtureBoard, plus a caller of the API itself and a workflow inside it. */
function board(): Board {
  const b = fixtureBoard();
  b.relations.push({ id: 'r-web-api', from: 'web', to: 'api', protocol: 'https' });
  b.workflows!.push({ id: 'w-ctrl', name: 'Inside', entry: 'ctrl', request: {} });
  return b;
}

/** fixtureBoard with a second container holding a table the repository writes. */
function withStore(): Board {
  const b = board();
  b.elements.push({ id: 'store', parentId: 'shop', level: 'container', name: 'Store' });
  b.elements.push({ id: 'table', parentId: 'store', level: 'component', name: 'Table' });
  b.relations.push({ id: 'r-repo-table', from: 'repo', to: 'table' });
  return b;
}

const apply = (b: Board, ops: EditOp[]) => ops.reduce(applyEdit, b);
const el = (b: Board, id: string) => b.elements.find((e) => e.id === id)!;

/** What is drawn, in an order of its own: a switch moves contents to the end. */
const drawn = (b: Board) => ({
  elements: b.elements.map((e) => e.id).sort(),
  relations: b.relations.map((r) => r.id).sort(),
  workflows: (b.workflows ?? []).map((w) => w.id).sort(),
});
const original = drawn(board());

/** The queue the revised API publishes to, instead of the repository. */
const queue: BoardElement = { id: 'queue', parentId: 'api', level: 'component', name: 'Queue' };
/** A new version of the API that drops the repository for a queue. */
const revise: EditOp[] = [
  { type: 'newVersion', id: 'api' },
  { type: 'deleteElement', id: 'repo' },
  { type: 'addElement', element: queue },
  { type: 'addRelation', relation: { id: 'r-ctrl-queue', from: 'ctrl', to: 'queue' } },
  { type: 'updateElement', id: 'api', patch: { name: 'API 2', fill: '#112233', corners: 'sharp' } },
];

describe('newVersion', () => {
  it('stores what the box holds and draws a copy, moving nothing', () => {
    const b = apply(board(), [{ type: 'newVersion', id: 'api' }]);
    expect(drawn(b)).toEqual(original);
    const api = el(b, 'api');
    expect(api.versionName).toBe('version 2');
    expect(versionNames(api)).toEqual(['version 1', 'version 2']);
    const [first, second] = api.versions!;
    expect(second).toEqual({ name: 'version 2' });
    expect(first.component).toEqual({ name: 'API' });
    expect(first.elements?.map((e) => e.id)).toEqual(['ctrl', 'repo']);
    // Its own arrows and those reaching inside it, not the call into it.
    expect(first.relations?.map((r) => r.id)).toEqual(['r-web-ctrl', 'r-ctrl-repo', 'r-repo-db', 'r-ctrl-idp', 'r-api-db']);
    expect(first.workflows?.map((w) => w.id)).toEqual(['w-ctrl']);
  });

  const link = (i: number) => ({ id: `r-${i}`, from: 'ctrl', to: 'db' });
  const full: { what: string; fill: (b: Board) => void; fits: number; refused: string }[] = [
    {
      what: 'elements',
      fill: (b) => {
        for (let i = 0; i < 700; i++) b.elements.push({ id: `e-${i}`, parentId: 'api', level: 'component', name: 'E' });
      },
      fits: 1,
      refused: 'over 2000 elements',
    },
    {
      what: 'connections',
      fill: (b) => {
        for (let i = 0; i < 2000; i++) b.relations.push(link(i));
      },
      fits: 1,
      refused: 'over 5000 connections',
    },
    {
      what: 'workflows',
      fill: (b) => {
        for (let i = 0; i < 60; i++) b.workflows!.push({ id: `w-${i}`, name: 'W', entry: 'ctrl', request: {} });
      },
      fits: 2,
      refused: 'over 200 workflows',
    },
  ];
  it.each(full)('refuses a copy the file could not hold: $what', ({ fill, fits, refused }) => {
    let b = board();
    fill(b);
    for (let i = 0; i < fits; i++) b = applyEdit(b, { type: 'newVersion', id: 'api' });
    expect(() => applyEdit(b, { type: 'newVersion', id: 'api' })).toThrow(refused);
  });

  it('refuses a 21st', () => {
    let b = board();
    for (let i = 0; i < 19; i++) b = applyEdit(b, { type: 'newVersion', id: 'api' });
    expect(versionNames(el(b, 'api'))).toHaveLength(20);
    expect(() => applyEdit(b, { type: 'newVersion', id: 'api' })).toThrow(EditError);
  });
});

describe('switchVersion', () => {
  const revised = apply(board(), revise);
  const cases: { name: string; to: string[]; want: ReturnType<typeof drawn>; apiName: string; fill?: string; corners?: string }[] = [
    { name: 'version 1 as it was', to: ['version 1'], want: original, apiName: 'API' },
    {
      name: 'and the revision again',
      to: ['version 1', 'version 2'],
      want: drawn(revised),
      apiName: 'API 2',
      fill: '#112233',
      corners: 'sharp',
    },
  ];
  it.each(cases)('draws $name', ({ to, want, apiName, fill, corners }) => {
    const b = apply(revised, to.map((name) => ({ type: 'switchVersion', id: 'api', name }) as const));
    expect(drawn(b)).toEqual(want);
    expect(el(b, 'api').name).toBe(apiName);
    expect(el(b, 'api').fill).toBe(fill);
    expect(el(b, 'api').corners).toBe(corners);
    expect(el(b, 'api').versionName).toBe(to[to.length - 1] === 'version 1' ? undefined : 'version 2');
    // Placement is the box's, not a version's.
    expect(el(b, 'api').parentId).toBe('shop');
  });

  it('keeps a box inside its version', () => {
    const b = apply(revised, [{ type: 'switchVersion', id: 'api', name: 'version 1' }]);
    expect([...subtreeIds(buildHierarchy(b.elements), 'api')].sort()).toEqual(['api', 'ctrl', 'repo']);
  });

  it('keeps a workflow moved outside since, rather than its stored twin', () => {
    const b = apply(board(), [
      { type: 'newVersion', id: 'api' },
      { type: 'updateWorkflow', id: 'w-ctrl', patch: { entry: 'db' } },
      { type: 'switchVersion', id: 'api', name: 'version 1' },
    ]);
    expect((b.workflows ?? []).filter((w) => w.id === 'w-ctrl').map((w) => w.entry)).toEqual(['db']);
  });

  it('keeps an arrow with the version holding its other end until that is drawn', () => {
    const b = apply(withStore(), [
      { type: 'newVersion', id: 'api' },
      { type: 'addRelation', relation: { id: 'r-ctrl-table', from: 'ctrl', to: 'table' } },
      { type: 'switchVersion', id: 'api', name: 'version 1' },
      { type: 'newVersion', id: 'store' },
      { type: 'deleteElement', id: 'table' },
      // The table is stored now, so the arrow cannot be drawn yet.
      { type: 'switchVersion', id: 'api', name: 'version 2' },
    ]);
    expect(drawn(b).relations).not.toContain('r-ctrl-table');
    const back = applyEdit(b, { type: 'switchVersion', id: 'store', name: 'version 1' });
    expect(drawn(back).relations).toEqual(expect.arrayContaining(['r-ctrl-table', 'r-repo-table']));
  });

  it('never parks an arrow in a version that cannot draw its other end', () => {
    // q holds e and x; e holds a, which calls x.
    const nested: Board = {
      id: 'n', name: 'N', version: 1,
      elements: [
        { id: 'q', level: 'context', name: 'Q' },
        { id: 'e', parentId: 'q', level: 'container', name: 'E' },
        { id: 'a', parentId: 'e', level: 'component', name: 'A' },
        { id: 'x', parentId: 'q', level: 'container', name: 'X' },
      ],
      relations: [{ id: 'a-x', from: 'a', to: 'x' }],
    };
    const b = apply(nested, [
      { type: 'newVersion', id: 'e' },
      { type: 'deleteElement', id: 'a' },
      { type: 'addElement', element: { id: 'b', parentId: 'e', level: 'component', name: 'B' } },
      { type: 'newVersion', id: 'q' },
      { type: 'deleteElement', id: 'x' },
      // Draws a again, whose arrow has nowhere to go: x is only in q's version 1,
      // where a is not.
      { type: 'switchVersion', id: 'e', name: 'version 1' },
    ]);
    const q1 = el(b, 'q').versions![0];
    expect(q1.relations?.map((r) => r.id) ?? []).not.toContain('a-x');
    // Nothing is lost: q's version 1 has it with its own copy of e's version 1.
    const back = apply(b, [{ type: 'switchVersion', id: 'q', name: 'version 1' }, { type: 'switchVersion', id: 'e', name: 'version 1' }]);
    expect(back.relations.map((r) => r.id)).toEqual(['a-x']);
  });

  it('holds versions inside versions', () => {
    const nested = apply(board(), [{ type: 'newVersion', id: 'api' }, { type: 'newVersion', id: 'shop' }, { type: 'deleteElement', id: 'api' }]);
    const b = applyEdit(nested, { type: 'switchVersion', id: 'shop', name: 'version 1' });
    expect(versionNames(el(b, 'api'))).toEqual(['version 1', 'version 2']);
    expect(drawn(b)).toEqual(original);
  });

  const refused: { name: string; op: EditOp }[] = [
    { name: 'a version there is not', op: { type: 'switchVersion', id: 'api', name: 'version 9' } },
    { name: 'the version already drawn', op: { type: 'switchVersion', id: 'api', name: 'version 2' } },
    { name: 'a box that is not there', op: { type: 'switchVersion', id: 'nope', name: 'version 1' } },
  ];
  it.each(refused)('refuses $name', ({ op }) => {
    expect(() => applyEdit(apply(board(), [{ type: 'newVersion', id: 'api' }]), op)).toThrow(EditError);
  });
});

describe('deleteVersion', () => {
  const cases: { name: string; before: EditOp[]; names: string[]; versionName?: string; versions: number }[] = [
    { name: 'the newest draws the one before', before: revise, names: ['version 1'], versions: 0 },
    {
      name: 'the oldest draws the one after',
      before: [...revise, { type: 'switchVersion', id: 'api', name: 'version 1' }],
      names: ['version 2'],
      versionName: 'version 2',
      versions: 0,
    },
    {
      name: 'one of three keeps the other two',
      before: [{ type: 'newVersion', id: 'api' }, { type: 'newVersion', id: 'api' }],
      names: ['version 1', 'version 2'],
      versionName: 'version 2',
      versions: 2,
    },
  ];
  it.each(cases)('$name', ({ before, names, versionName, versions }) => {
    const b = applyEdit(apply(board(), before), { type: 'deleteVersion', id: 'api' });
    expect(versionNames(el(b, 'api'))).toEqual(names);
    expect(el(b, 'api').versionName).toBe(versionName);
    expect(el(b, 'api').versions?.length ?? 0).toBe(versions);
  });

  it('refuses the only version', () => {
    expect(() => applyEdit(board(), { type: 'deleteVersion', id: 'api' })).toThrow(EditError);
  });
});

describe('deleting a box', () => {
  it('leaves no stored version pointing at it', () => {
    const b = apply(board(), [{ type: 'newVersion', id: 'api' }, { type: 'deleteElement', id: 'idp' }]);
    expect(el(b, 'api').versions![0].relations?.map((r) => r.id)).not.toContain('r-ctrl-idp');
    const back = applyEdit(b, { type: 'switchVersion', id: 'api', name: 'version 1' });
    expect(drawn(back).relations).not.toContain('r-ctrl-idp');
  });

  it('keeps a stored arrow to a box another stored version still has', () => {
    const b = apply(withStore(), [
      { type: 'newVersion', id: 'api' },
      { type: 'newVersion', id: 'store' },
      { type: 'deleteElement', id: 'table' },
    ]);
    expect(el(b, 'api').versions![0].relations?.map((r) => r.id)).toContain('r-repo-table');
  });
});

describe('renameVersion', () => {
  const cases: { name: string; before: EditOp[]; to: string; names: string[]; versionName?: string }[] = [
    { name: 'the only version', before: [], to: ' beta ', names: ['beta'], versionName: 'beta' },
    { name: 'back to version 1', before: [{ type: 'renameVersion', id: 'api', name: 'beta' }], to: 'version 1', names: ['version 1'] },
    {
      name: 'the drawn one of two',
      before: [{ type: 'newVersion', id: 'api' }],
      to: 'with a queue',
      names: ['version 1', 'with a queue'],
      versionName: 'with a queue',
    },
  ];
  it.each(cases)('renames $name', ({ before, to, names, versionName }) => {
    const b = applyEdit(apply(board(), before), { type: 'renameVersion', id: 'api', name: to });
    expect(versionNames(el(b, 'api'))).toEqual(names);
    expect(el(b, 'api').versionName).toBe(versionName);
  });

  it('takes 512 characters in any script, however many bytes or code units', () => {
    for (const name of ['é'.repeat(512), '😀'.repeat(512)]) {
      const b = apply(board(), [{ type: 'newVersion', id: 'api' }, { type: 'renameVersion', id: 'api', name }]);
      expect(el(b, 'api').versionName).toBe(name);
    }
  });

  const refused: { name: string; to: string }[] = [
    { name: 'no name', to: '  ' },
    { name: "another version's name", to: 'version 1' },
    { name: 'a name past 512 characters', to: 'é'.repeat(513) },
  ];
  it.each(refused)('refuses $name', ({ to }) => {
    const b = apply(board(), [{ type: 'newVersion', id: 'api' }]);
    expect(() => applyEdit(b, { type: 'renameVersion', id: 'api', name: to })).toThrow(EditError);
  });
});

describe('changing a level', () => {
  // Version 2 of the API has nothing inside; version 1 still has components.
  const emptied = () => apply(board(), [
    { type: 'newVersion', id: 'api' },
    { type: 'deleteElement', id: 'ctrl' },
    { type: 'deleteElement', id: 'repo' },
  ]);

  it('keeps a box no deeper than what any of its versions holds', () => {
    expect(() => applyEdit(emptied(), { type: 'updateElement', id: 'api', patch: { level: 'code' } }))
      .toThrow('in version 1, Controller is a component and cannot sit inside a code');
  });

  it('allows a level every version fits', () => {
    const b = applyEdit(emptied(), { type: 'updateElement', id: 'api', patch: { level: 'component' } });
    expect(el(b, 'api').level).toBe('component');
  });
});

describe('takenIds and catalogUses', () => {
  const b = apply(board(), [
    { type: 'updateElement', id: 'api', patch: { catalogId: 'custom.gate' } },
    { type: 'setTransforms', scope: { kind: 'element', id: 'repo' }, transforms: [{ id: 't-repo', ops: [{ op: 'log' }] }] },
    ...revise,
    { type: 'updateElement', id: 'api', patch: { catalogId: undefined } },
  ]);

  it('count what only stored versions hold', () => {
    expect([...takenIds(b).elements]).toEqual(expect.arrayContaining(['repo', 'queue']));
    expect([...takenIds(b).relations]).toEqual(expect.arrayContaining(['r-ctrl-repo', 'r-ctrl-queue']));
    expect(takenIds(b).transforms.has('t-repo')).toBe(true);
    expect(takenIds(b).workflows.has('w-ctrl')).toBe(true);
    expect(catalogUses(b.elements).filter((u) => u.catalogId === 'custom.gate').map((u) => u.id)).toEqual(['api']);
  });
});
