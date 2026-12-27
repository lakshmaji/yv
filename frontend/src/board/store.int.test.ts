// The board store wired to real PGlite, the real repo, the real persister
// and the real simulator (in-process), with only Go faked.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Board, BoardImportResult, CustomComponent } from '../types';
import { customComponents, setCustomComponents, setDesignIcons } from './catalog/custom';
import { getEntry } from './catalog/registry';
import { base64ToBlob, blobToBase64, dumpBoardDb, openBoardDb, type BoardDb } from './db/client';
import { createPersister } from './db/persist';
import { listRuns, loadBoard } from './db/repo';
import { createBoardStore, type BoardBridge, type BoardStore, type ComponentBridge, type Drop } from './store';
import { simulate } from './sim/engine';
import { functionEvaluator } from './sim/evaluator';
import type { SimRunner } from './sim/host';
import { sampleBoard } from './sample';
import { parse } from 'yaml';
import example from '../../../docs/examples/board.yaml?raw';

const inProcessSim: SimRunner = { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) };
// Holds a finished simulation back, as a slow script would.
let simDone: Promise<void> = Promise.resolve();
function holdSim(): () => void {
  let release!: () => void;
  simDone = new Promise((r) => { release = r; });
  return release;
}

let db: BoardDb;
let store: BoardStore;
let snapshots: string[];
let bridge: BoardBridge & { nextImport: BoardImportResult; exported: Board[] };

beforeEach(async () => {
  db = await openBoardDb();
  snapshots = [];
  bridge = {
    nextImport: {},
    exported: [],
    async ImportBoard() { return this.nextImport; },
    async ExportBoard(b) { this.exported.push(b); return '/tmp/out.board.yaml'; },
  };
  const persister = createPersister({
    dump: async () => blobToBase64(await dumpBoardDb(db)),
    save: async (b64) => { snapshots.push(b64); return 'ok'; },
    delayMs: 5,
  });
  simDone = Promise.resolve();
  const sim: SimRunner = { run: async (b, w) => { await simDone; return inProcessSim.run(b, w); } };
  store = createBoardStore({ db, persister, sim, bridge, saveDelayMs: 1, rerunDelayMs: 1 });
});
afterEach(async () => {
  store.dispose();
  setCustomComponents([]);
  setDesignIcons(new Map());
  await db.close();
});

describe('boards', () => {
  it('creates, lists and opens a board', async () => {
    const b = await store.create('Payments');
    expect(store.board()?.name).toBe('Payments');
    expect(store.boards().map((x) => x.id)).toEqual([b!.id]);
  });

  it('refuses an empty name', async () => {
    await store.create('  ');
    expect(store.notice()?.kind).toBe('error');
    expect(store.board()).toBeNull();
  });

  it('opening the sample twice gives two boards', async () => {
    await store.createSample();
    await store.createSample();
    expect(store.boards()).toHaveLength(2);
    expect(new Set(store.boards().map((b) => b.id)).size).toBe(2);
  });

  it('removing the open board closes it', async () => {
    const b = await store.create('Gone');
    await store.remove(b!.id);
    expect(store.board()).toBeNull();
    expect(store.boards()).toEqual([]);
  });
});

describe('rename', () => {
  const cases: { name: string; open: boolean; to: string; want: string; error?: boolean }[] = [
    { name: 'the open board', open: true, to: 'Storefront', want: 'Storefront' },
    { name: 'a board that is not open', open: false, to: 'Storefront', want: 'Storefront' },
    { name: 'trims whitespace', open: false, to: '  Storefront  ', want: 'Storefront' },
    { name: 'refuses an empty name', open: true, to: '   ', want: 'Shop', error: true },
  ];
  it.each(cases)('$name', async ({ open, to, want, error }) => {
    const b = (await store.create('Shop'))!;
    if (!open) await store.close();
    await store.rename(b.id, to);
    expect(store.boards().find((x) => x.id === b.id)?.name).toBe(want);
    expect((await loadBoard(db, b.id))!.name).toBe(want);
    expect(store.notice()?.kind === 'error').toBe(!!error);
    // Renaming never opens or closes a board.
    expect(store.board()?.id ?? null).toBe(open ? b.id : null);
  });

  it('renaming the open board can be undone', async () => {
    const b = (await store.create('Shop'))!;
    await store.rename(b.id, 'Storefront');
    store.undo();
    await store.flush();
    expect(store.board()?.name).toBe('Shop');
    expect((await loadBoard(db, b.id))!.name).toBe('Shop');
  });
});

describe('edit → PGlite → snapshot → restore', () => {
  it('an edit reaches the database and survives a snapshot restore', async () => {
    const b = await store.create('Shop');
    expect(store.edit({ type: 'addElement', element: { id: 'api', level: 'context', name: 'API' } })).toBe(true);
    await store.flush();
    expect((await loadBoard(db, b!.id))!.elements.map((e) => e.id)).toEqual(['api']);

    // Restore the last snapshot into a brand new database.
    const restored = await openBoardDb(base64ToBlob(snapshots.at(-1)!));
    expect((await loadBoard(restored, b!.id))!.elements.map((e) => e.id)).toEqual(['api']);
    await restored.close();
  });

  it('undo and redo are persisted too', async () => {
    const b = await store.create('Shop');
    store.edit({ type: 'addElement', element: { id: 'a', level: 'context', name: 'A' } });
    store.edit({ type: 'addElement', element: { id: 'b', level: 'context', name: 'B' } });
    store.undo();
    await store.flush();
    expect((await loadBoard(db, b!.id))!.elements.map((e) => e.id)).toEqual(['a']);
    store.redo();
    await store.flush();
    expect((await loadBoard(db, b!.id))!.elements.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('a rejected edit leaves a notice and changes nothing', async () => {
    await store.create('Shop');
    expect(store.edit({ type: 'addRelation', relation: { id: 'r', from: 'x', to: 'y' } })).toBe(false);
    expect(store.notice()?.text).toMatch(/both ends/);
    expect(store.canUndo()).toBe(false);
  });

  it('deleting the focused element moves focus back to the root', async () => {
    await store.createSample();
    expect(store.drill('shop')).toBe(true);
    store.edit({ type: 'deleteElement', id: 'shop' });
    expect(store.focus()).toBeNull();
  });
});

describe('placing catalog components', () => {
  const cases: { name: string; focus: string | null; entry: string; level: string; parent?: string }[] = [
    { name: 'at the root', focus: null, entry: 'aws.lambda', level: 'container' },
    { name: 'inside a system', focus: 'shop', entry: 'aws.sqs', level: 'container', parent: 'shop' },
    { name: 'a context-level entry inside a component is clamped', focus: 'orders', entry: 'generic.person', level: 'component', parent: 'orders' },
  ];
  it.each(cases)('$name', async ({ focus, entry, level, parent }) => {
    await store.createSample();
    if (focus) store.focusTo(focus);
    const id = store.place(entry, { x: 10, y: 20 })!;
    const el = store.board()!.elements.find((e) => e.id === id)!;
    expect(el).toMatchObject({ catalogId: entry, level, x: 10, y: 20 });
    expect(el.parentId).toBe(parent);
    expect(store.selection()).toEqual({ kind: 'element', id });
    expect(store.mode()).toBe('edit');
  });

  it('copies default transforms with ids unique across the board', async () => {
    await store.createSample();
    store.place('aws.cognito', { x: 0, y: 0 });
    store.place('aws.cognito', { x: 0, y: 0 });
    const ids = [...store.transformIds(store.board()!)];
    const all = [
      ...(store.board()!.transforms ?? []),
      ...store.board()!.elements.flatMap((e) => e.transforms ?? []),
      ...store.board()!.relations.flatMap((r) => r.transforms ?? []),
    ];
    expect(all).toHaveLength(ids.length);
  });

  it('uses the placement hint when no point is given', async () => {
    await store.create('Empty');
    store.setPlacementHint(() => ({ x: 300, y: 400 }));
    const id = store.place('generic.redis')!;
    expect(store.board()!.elements.find((e) => e.id === id)).toMatchObject({ x: 300, y: 400 });
  });

  const drops: {
    name: string;
    sample?: boolean;
    drop: Drop | null;
    want: { parentId?: string; x?: number; y?: number; birdsEye?: { x: number; y: number } } | null;
  }[] = [
    { name: 'on the open level, at the point', drop: { kind: 'level', at: { x: 400, y: 252 } }, want: { x: 400, y: 252 } },
    {
      name: "bird's-eye, on the board: the top level, drawn where it was dropped",
      drop: { kind: 'birdseye', parentId: null, at: { x: 200, y: 152 } },
      want: { x: 40, y: 40, birdsEye: { x: 200, y: 152 } },
    },
    {
      name: "bird's-eye, above and left of the board's origin: kept there",
      drop: { kind: 'birdseye', parentId: null, at: { x: -50, y: -28 } },
      want: { birdsEye: { x: -50, y: -28 } },
    },
    {
      name: "bird's-eye, on a frame: inside it, beside its children on their level",
      sample: true,
      drop: { kind: 'birdseye', parentId: 'eks', at: { x: 60, y: 42 } },
      want: { parentId: 'eks', birdsEye: { x: 60, y: 42 } },
    },
    { name: 'a drop the canvas refuses adds nothing', drop: null, want: null },
  ];
  it.each(drops)('placeAt: $name', async ({ sample, drop, want }) => {
    if (sample) await store.createSample();
    else await store.create('Empty');
    const n = store.board()!.elements.length;
    const seen: { clientX: number; clientY: number }[] = [];
    store.setDropPoint((c) => {
      seen.push(c);
      return drop;
    });
    const id = store.placeAt('generic.redis', { clientX: 7, clientY: 9 });
    expect(seen).toEqual([{ clientX: 7, clientY: 9 }]);
    if (!want) {
      expect(id).toBeNull();
      expect(store.board()!.elements).toHaveLength(n);
      return;
    }
    const el = store.board()!.elements.find((e) => e.id === id)!;
    expect(el).toMatchObject(want);
    if (!want.parentId) expect(el.parentId).toBeUndefined();
    if (!want.birdsEye) expect(el.birdsEye).toBeUndefined();
    // Never on top of what is already on its level, in the levels view.
    for (const o of store.board()!.elements) {
      if (o.id === el.id || (o.parentId ?? null) !== (el.parentId ?? null) || drop?.kind === 'level') continue;
      expect(el.x!).toBeGreaterThanOrEqual((o.x ?? 0) + (o.w ?? 200));
    }
  });

  it('an unknown entry adds nothing', async () => {
    await store.create('Empty');
    expect(store.place('aws.nope')).toBeNull();
    expect(store.board()!.elements).toEqual([]);
  });
});

describe('tools', () => {
  const cases: { name: string; steps: (s: BoardStore) => void; tool: 'select' | 'line'; mode: 'view' | 'edit' }[] = [
    { name: 'starts with Select, in View mode', steps: () => {}, tool: 'select', mode: 'view' },
    { name: 'picking Line switches to Edit mode', steps: (s) => s.setTool('line'), tool: 'line', mode: 'edit' },
    { name: 'leaving Edit mode puts Line down', steps: (s) => { s.setTool('line'); s.setMode('view'); }, tool: 'select', mode: 'view' },
    { name: 'going back to Select stays in Edit mode', steps: (s) => { s.setTool('line'); s.setTool('select'); }, tool: 'select', mode: 'edit' },
    { name: 'Edit mode alone does not pick Line up', steps: (s) => s.setMode('edit'), tool: 'select', mode: 'edit' },
  ];
  it.each(cases)('$name', async ({ steps, tool, mode }) => {
    await store.createSample();
    steps(store);
    expect(store.tool()).toBe(tool);
    expect(store.mode()).toBe(mode);
  });
});

describe('navigation', () => {
  const cases: { name: string; steps: (s: BoardStore) => void; focus: string | null }[] = [
    { name: 'drill one level', steps: (s) => s.drill('shop'), focus: 'shop' },
    { name: 'drill to code level', steps: (s) => { s.drill('shop'); s.drill('eks'); s.drill('orders'); }, focus: 'orders' },
    { name: 'a leaf cannot be drilled', steps: (s) => { s.drill('customer'); }, focus: null },
    { name: 'up from a level', steps: (s) => { s.drill('shop'); s.drill('eks'); s.up(); }, focus: 'shop' },
    { name: 'up at the root stays', steps: (s) => { s.up(); }, focus: null },
    { name: 'focusTo an unknown id goes to the root', steps: (s) => s.focusTo('ghost'), focus: null },
  ];
  it.each(cases)('$name', async ({ steps, focus }) => {
    await store.createSample();
    steps(store);
    expect(store.focus()).toBe(focus);
  });
});

describe('import and export', () => {
  it('imports a valid board, keeping an existing one with the same id', async () => {
    await store.createSample();
    bridge.nextImport = { path: '/x.yaml', board: sampleBoard() };
    await store.importFile();
    expect(store.boards()).toHaveLength(2);
    expect(store.board()?.name).toMatch(/\(copy\)$/);
    expect(store.notice()?.kind).toBe('info');
  });

  it('shows every reason an import was rejected', async () => {
    bridge.nextImport = { path: '/bad.yaml', errors: ['a', 'b'] };
    await store.importFile();
    expect(store.notice()).toMatchObject({ kind: 'error', details: ['a', 'b'] });
    expect(store.boards()).toEqual([]);
  });

  it('a cancelled import does nothing', async () => {
    bridge.nextImport = {};
    await store.importFile();
    expect(store.notice()).toBeNull();
  });

  it('exports the current board', async () => {
    await store.createSample();
    await store.exportCurrent();
    expect(bridge.exported[0].id).toBe('aws-shop');
    expect(store.notice()?.text).toMatch(/exported to/);
  });
});

describe('workflows and the time machine', () => {
  it('runs a workflow, records it, and replays it', async () => {
    await store.createSample();
    await store.runWorkflow('checkout');
    const t = store.trace()!;
    expect(t.outcome.status).toBe(200);
    expect(store.timeline()).toMatchObject({ cursor: 0, length: t.frames.length });
    expect(store.runs()).toHaveLength(1);

    store.replay({ type: 'play' });
    store.replay({ type: 'tick' });
    store.replay({ type: 'tick' });
    store.replay({ type: 'pause' });
    expect(store.timeline()).toMatchObject({ cursor: 2, playing: false });
    store.replay({ type: 'stepBack' });
    expect(store.frame()!.index).toBe(1);
    store.replay({ type: 'jumpTo', index: t.frames.length - 1 });
    expect(store.frame()!.kind).toBe('end');
  });

  it('hot re-run: editing a transform keeps the cursor and changes the packet at that hop', async () => {
    await store.createSample();
    await store.runWorkflow('checkout');
    const arriveAtDns = store.trace()!.frames.findIndex((f) => f.kind === 'arrive' && f.at === 'route53');
    store.replay({ type: 'jumpTo', index: arriveAtDns + 1 });
    const before = store.frame()!;
    expect(before.packet.headers!['x-team']).toBeUndefined();

    store.edit({
      type: 'setTransforms', scope: { kind: 'board' },
      transforms: [...(store.board()!.transforms ?? []), { id: 'team', ops: [{ op: 'setHeader', args: { name: 'x-team', value: 'shop' } }] }],
    });
    // The edit schedules a re-run once edits pause.
    await new Promise((r) => setTimeout(r, 50));
    expect(store.timeline().cursor).toBe(arriveAtDns + 1);
    expect(store.frame()!.packet.headers!['x-team']).toBe('shop');
    // A hot re-run is not a recorded run.
    expect(store.runs()).toHaveLength(1);
  });

  it('a recorded run reopens exactly as it ran, even after edits', async () => {
    await store.createSample();
    await store.runWorkflow('checkout');
    const original = structuredClone(store.trace());
    store.setAutoRerun(false);
    store.edit({ type: 'setTransforms', scope: { kind: 'board' }, transforms: [] });
    await store.flush();
    await store.openRun(store.runs()[0].id);
    expect(store.trace()).toEqual(original);
  });

  it('a past run says which versions of its components it went through', async () => {
    await store.createSample();
    await store.runWorkflow('checkout');
    expect(store.edit({ type: 'newVersion', id: 'orders' })).toBe(true);
    await store.runWorkflow('checkout');
    const [second, first] = store.runs();
    expect(first.ran).toEqual([]);
    expect(second.ran).toEqual([{ name: 'Orders service', version: 'version 2' }]);
    // Reopened, a run is the trace alone, as it was made.
    const made = structuredClone(store.trace());
    await store.openRun(second.id);
    expect(store.trace()).toEqual(made);
  });

  it('a NATS fan-out replays its consumers in parallel, through PGlite and back', async () => {
    // The documented example: one event to a mailer and to one of two billing
    // workers in a queue group. Imported, so the group goes through the repo.
    bridge.nextImport = { path: '/board.yaml', board: parse(example) as Board };
    await store.importFile();
    const reloaded = await loadBoard(db, store.board()!.id);
    expect(reloaded!.relations.filter((r) => r.group === 'billing')).toHaveLength(2);

    await store.runWorkflow('create-order');
    const t = store.trace()!;
    expect(t.lanes).toHaveLength(3);
    for (let i = 1; i < t.frames.length; i++) expect(t.frames[i].t).toBeGreaterThanOrEqual(t.frames[i - 1].t);

    // Somewhere in the replay both consumers are busy at once: the stepped
    // packet is on one consumer lane while the other is drawn in flight.
    let parallel = -1;
    for (let i = 0; i < t.frames.length && parallel < 0; i++) {
      store.replay({ type: 'jumpTo', index: i });
      if (store.frame()!.lane > 0 && store.lanesInFlight().some((f) => f.lane > 0)) parallel = i;
    }
    expect(parallel).toBeGreaterThan(0);
    store.replay({ type: 'jumpTo', index: t.frames.length - 1 });
    expect(store.lanesInFlight()).toEqual([]);
  });

  it('the documented versions are imported, and switching replays the other one', async () => {
    bridge.nextImport = { path: '/board.yaml', board: parse(example) as Board };
    await store.importFile();
    const id = store.board()!.id;
    const inside = (b: Board) => b.elements.filter((e) => e.parentId === 'api').map((e) => e.id);
    const arrivals = () => store.trace()!.frames.filter((f) => f.kind === 'arrive').map((f) => f.at);
    expect(inside(store.board()!)).toEqual(['handler']);

    expect(store.edit({ type: 'switchVersion', id: 'api', name: 'version 1' })).toBe(true);
    await store.runWorkflow('direct-order');
    expect(arrivals()).toContain('db');
    await store.flush();
    const first = (await loadBoard(db, id))!;
    expect(inside(first)).toEqual(['express']);
    const api = first.elements.find((e) => e.id === 'api')!;
    expect([api.technology, api.versionName]).toEqual(['Node.js', undefined]);
    expect(api.versions?.[1].elements?.map((e) => e.id)).toEqual(['handler']);

    // The run belongs to a workflow version 1 alone has; it is not lost.
    expect(store.edit({ type: 'switchVersion', id: 'api', name: 'version 2' })).toBe(true);
    await store.flush();
    expect(inside((await loadBoard(db, id))!)).toEqual(['handler']);
    expect(await listRuns(db, id, 'direct-order')).toHaveLength(1);
  });

  it('follow mode moves focus to where the packet is', async () => {
    await store.createSample();
    await store.runWorkflow('checkout');
    store.setFollow(true);
    const idx = store.trace()!.frames.findIndex((f) => f.kind === 'arrive' && f.at === 'checkout-handler');
    store.replay({ type: 'jumpTo', index: idx });
    expect(store.focus()).toBe('orders');
  });

  it('runs survive the board being saved and reopened', async () => {
    const b = await store.createSample();
    await store.runWorkflow('checkout-no-token');
    await store.flush();
    await store.close();
    await store.open(b!.id);
    await store.selectWorkflow('checkout-no-token');
    expect(store.runs()).toHaveLength(1);
    await store.openRun(store.runs()[0].id);
    expect(store.trace()!.outcome.status).toBe(401);
  });
});

/** Go's component store, in memory, refusing what Go would refuse. */
function fakeComponents(): ComponentBridge & { saved: CustomComponent[] } {
  let list: CustomComponent[] = [];
  return {
    saved: [],
    async ListBoardComponents() {
      return list.map((c) => ({ ...c, iconUrl: c.icon ? `data:image/png;base64,${c.icon}` : undefined }));
    },
    async SaveBoardComponent(c) {
      if (!c.label.trim()) return 'component: a name is required';
      this.saved.push(c);
      list = [...list.filter((x) => x.id !== c.id), c];
      return '';
    },
    async DeleteBoardComponent(id) {
      if (!list.some((c) => c.id === id)) return `no component "${id}"`;
      list = list.filter((c) => c.id !== id);
      return '';
    },
    async PickBoardComponentIcon() {
      return { icon: 'abc.png', url: 'data:image/png;base64,abc' };
    },
  };
}

describe('a simulation that finishes after the view has moved on', () => {
  const moves = [
    { name: 'onto another board', move: async () => { await store.createSample('chat'); } },
    { name: 'onto another workflow', move: async () => { await store.selectWorkflow('create-order'); } },
    { name: 'off every board', move: async () => { await store.close(); } },
  ];

  it.each(moves)('a run is recorded but not replayed $name', async ({ move }) => {
    const b = (await store.createSample())!;
    const release = holdSim();
    const run = store.runWorkflow('checkout');
    await move();
    release();
    await run;
    expect(store.trace()).toBeNull();
    expect(store.running()).toBe(false);
    expect(await listRuns(db, b.id, 'checkout')).toHaveLength(1);
  });

  it('the Run button of another board does not say it is running', async () => {
    const b = (await store.createSample())!;
    const release = holdSim();
    const run = store.runWorkflow('checkout');
    expect(store.running()).toBe(true);
    await store.createSample('chat');
    expect(store.running()).toBe(false);
    await store.open(b.id);
    expect(store.running()).toBe(true);
    release();
    await run;
    expect(store.running()).toBe(false);
    expect(store.trace()?.workflowId).toBe('checkout');
  });

  // One board id was remembered, so the next board's run took its place and
  // the first board could be started again.
  it('a run on another board leaves this one running', async () => {
    const a = (await store.createSample())!;
    const release = holdSim();
    const run = store.runWorkflow('checkout');
    await store.createSample('chat');
    simDone = Promise.resolve();
    await store.runWorkflow('send-online');
    expect(store.running()).toBe(false);
    await store.open(a.id);
    expect(store.running()).toBe(true);
    release();
    await run;
    expect(store.running()).toBe(false);
  });

  it.each(moves)('a hot re-run is dropped $name', async ({ move }) => {
    await store.createSample();
    await store.runWorkflow('checkout');
    const release = holdSim();
    store.edit({ type: 'setTransforms', scope: { kind: 'board' }, transforms: [] });
    await new Promise((r) => setTimeout(r, 30));
    await move();
    release();
    await new Promise((r) => setTimeout(r, 30));
    expect(store.trace()).toBeNull();
  });
});

describe("the user's own components", () => {
  let comps: ReturnType<typeof fakeComponents>;
  const ledger: CustomComponent = {
    id: 'ledger', label: 'Ledger', kind: 'db', level: 'container', icon: 'abc.png',
    defaults: [{ id: 'd', name: 'stamp', ops: [{ op: 'setHeader', args: { name: 'x-ledger', value: '1' } }] }],
  };

  beforeEach(() => {
    store.dispose();
    comps = fakeComponents();
    const persister = createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 });
    store = createBoardStore({ db, persister, sim: inProcessSim, bridge, components: comps, saveDelayMs: 1 });
  });

  it('saves, lists with icons, and the catalog follows', async () => {
    expect(await store.saveComponent({ ...ledger, iconUrl: 'data:stale' })).toEqual([]);
    expect(comps.saved[0]).not.toHaveProperty('iconUrl');
    expect(customComponents().map((c) => c.iconUrl)).toEqual(['data:image/png;base64,abc.png']);
  });

  it('returns every reason a save was refused, and loads nothing', async () => {
    expect(await store.saveComponent({ ...ledger, label: ' ' })).toEqual(['component: a name is required']);
    expect(customComponents()).toEqual([]);
  });

  it('places one like a built-in, then counts where it is used, open board from memory', async () => {
    await store.saveComponent(ledger);
    const other = await store.create('Other');
    store.place('custom.ledger', { x: 0, y: 0 });
    await store.flush();
    const open = await store.create('Open');
    const id = store.place('custom.ledger', { x: 0, y: 0 })!;
    store.place('custom.ledger', { x: 300, y: 0 });
    expect(store.board()!.elements.find((e) => e.id === id)!.transforms?.[0].ops?.[0].op).toBe('setHeader');

    const usage = await store.componentUsage('ledger');
    expect(usage).toEqual([
      { boardId: open!.id, name: 'Open', count: 2 },
      { boardId: other!.id, name: 'Other', count: 1 },
    ]);
  });

  it('deleting keeps the placed boxes and their behaviour', async () => {
    await store.saveComponent(ledger);
    await store.create('B');
    const id = store.place('custom.ledger', { x: 0, y: 0 })!;
    expect(await store.deleteComponent('ledger')).toBeNull();
    expect(customComponents()).toEqual([]);
    const el = store.board()!.elements.find((e) => e.id === id)!;
    expect(el.catalogId).toBe('custom.ledger');
    expect(el.transforms).toHaveLength(1);
    expect(await store.deleteComponent('ledger')).toMatch(/no component/);
  });

  it('an empty list from Go, even as null, loads as none without an error', async () => {
    comps.ListBoardComponents = async () => null as unknown as CustomComponent[];
    await store.loadComponents();
    expect(customComponents()).toEqual([]);
    expect(store.notice()).toBeNull();
  });

  it('without a bridge, offers nothing and says so', async () => {
    store.dispose();
    const persister = createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 });
    store = createBoardStore({ db, persister, sim: inProcessSim, bridge });
    expect(store.canEditComponents).toBe(false);
    await store.loadComponents();
    expect(await store.saveComponent(ledger)).toEqual(['components are not available here']);
    expect((await store.pickComponentIcon()).error).toMatch(/not available/);
  });
});

describe('designs', () => {
  const drawn = (color: string) => ({
    v: 1 as const,
    items: [{ kind: 'stroke' as const, id: 's', points: [0, 0, 64, 64], color, width: 6 }],
  });

  it('a draft is not stored until saved', async () => {
    const d = store.draftDesign();
    expect(d.id).toMatch(/^design-[a-z0-9]{6}$/);
    expect(d.doc.items).toEqual([]);
    expect(store.designs()).toEqual([]);
    expect(await store.saveDesign({ ...d, name: 'Logo' })).toBe(true);
    expect(store.designs().map((x) => x.name)).toEqual(['Logo']);
  });

  it('saving schedules a snapshot, and the design survives a restart', async () => {
    const d = store.draftDesign();
    await store.saveDesign({ ...d, name: 'Mark', doc: drawn('#ff0000') });
    await store.flush();
    const restored = await openBoardDb(base64ToBlob(snapshots.at(-1)!));
    const again = createBoardStore({
      db: restored, persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
      sim: inProcessSim, bridge,
    });
    await again.refresh();
    expect(again.designs().map((x) => [x.name, x.doc])).toEqual([['Mark', drawn('#ff0000')]]);
    again.dispose();
    await restored.close();
  });

  it("a component drawn from a design follows it, and loses it when it is deleted", async () => {
    const d = store.draftDesign();
    await store.saveDesign({ ...d, name: 'Mark', doc: drawn('#ff0000') });
    setCustomComponents([{ id: 'mark', label: 'Mark', kind: 'service', level: 'container', design: d.id }]);
    const url = () => getEntry('custom.mark')?.iconUrl ?? '';
    expect(decodeURIComponent(url())).toContain('stroke="#ff0000"');

    await store.saveDesign({ ...d, name: 'Mark', doc: drawn('#00ff00') });
    expect(decodeURIComponent(url())).toContain('stroke="#00ff00"');
    expect(store.designUsers(d.id).map((c) => c.id)).toEqual(['mark']);

    await store.deleteDesign(d.id);
    expect(url()).toBe('');
    expect(store.designs()).toEqual([]);
  });

  const renames: { name: string; to: string; want: string }[] = [
    { name: 'renames', to: 'Brand', want: 'Brand' },
    { name: 'trims', to: '  Brand  ', want: 'Brand' },
    { name: 'a blank name gets a default', to: '   ', want: 'Untitled design' },
  ];
  it.each(renames)('rename $name', async ({ to, want }) => {
    const d = store.draftDesign();
    await store.saveDesign({ ...d, name: 'Logo' });
    expect(await store.renameDesign(d.id, to)).toBe(true);
    expect(store.designs()[0].name).toBe(want);
  });

  it('renaming a missing design reports false', async () => {
    expect(await store.renameDesign('ghost', 'x')).toBe(false);
  });
});

describe("bird's-eye view", () => {
  it('starts in levels, and switching keeps the board and its level', async () => {
    await store.createSample();
    expect(store.view()).toBe('levels');
    store.drill('shop');
    store.setView('birdseye');
    expect(store.view()).toBe('birdseye');
    expect(store.focus()).toBe('shop');
    store.setView('levels');
    expect(store.focus()).toBe('shop');
  });

  it('click-to-add puts a box on the top level, drawn in the middle of the view', async () => {
    await store.createSample();
    store.drill('shop');
    store.setView('birdseye');
    store.setPlacementHint(() => ({ x: 300, y: 400 }));
    const id = store.place('aws.s3')!;
    const el = store.board()!.elements.find((e) => e.id === id)!;
    expect(el.parentId).toBeUndefined();
    expect(el.birdsEye).toEqual({ x: 300, y: 400 });
    expect(store.view()).toBe('birdseye');
    expect(store.canUndo()).toBe(true);
  });

  const opens: { name: string; id: string; focus: string | null; selection: unknown; view: string }[] = [
    { name: 'a group opens inside it', id: 'eks', focus: 'eks', selection: null, view: 'levels' },
    { name: 'a top-level leaf opens the top with it selected', id: 'customer', focus: null, selection: { kind: 'element', id: 'customer' }, view: 'levels' },
    { name: 'a deep leaf opens its parent', id: 'checkout-handler', focus: 'orders', selection: { kind: 'element', id: 'checkout-handler' }, view: 'levels' },
    { name: 'an unknown id changes nothing', id: 'ghost', focus: null, selection: null, view: 'birdseye' },
  ];
  it.each(opens)('openFromBirdseye: $name', async ({ id, focus, selection, view }) => {
    await store.createSample();
    store.setView('birdseye');
    store.openFromBirdseye(id);
    expect(store.view()).toBe(view);
    expect(store.focus()).toBe(focus);
    expect(store.selection()).toEqual(selection);
  });

  it('follow mode does not change the level behind it', async () => {
    await store.createSample();
    store.setFollow(true);
    store.setView('birdseye');
    await store.runWorkflow(store.board()!.workflows![0].id);
    for (let i = 0; i < store.trace()!.frames.length; i++) store.replay({ type: 'jumpTo', index: i });
    expect(store.focus()).toBeNull();
  });
});
