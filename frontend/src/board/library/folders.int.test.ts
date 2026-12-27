// Projects and folders through the board store: real PGlite and repo, only Go
// faked.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boardFolder } from '../db/folders';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
    rerunDelayMs: 1,
  });
  await store.refresh();
});
afterEach(async () => {
  store.dispose();
  await db.close();
});

/** Each folder as "name" or "parent/name", sorted. */
const tree = () => {
  const byId = new Map(store.folders().map((f) => [f.id, f]));
  return store.folders().map((f) => (f.parentId ? `${byId.get(f.parentId)!.name}/${f.name}` : f.name)).sort();
};
/** Each board as "folder/name", sorted. */
const filed = () => {
  const names = new Map(store.folders().map((f) => [f.id, f.name]));
  return store.boards().map((b) => `${b.folderId ? names.get(b.folderId) : '-'}/${b.name}`).sort();
};
const folderId = (name: string) => store.folders().find((f) => f.name === name)!.id;

describe('projects', () => {
  it('a sample opened at home gets a project named for it; the next goes in the same one', async () => {
    await store.createSample('aws');
    expect(tree()).toEqual(['AWS shop']);
    expect(store.folder()).toBe(folderId('AWS shop'));
    await store.createSample('chat');
    expect(filed()).toEqual(['AWS shop/Chat app', 'AWS shop/Shop on AWS']);
  });

  it('a board made at home gets its own project, numbered when the name is taken', async () => {
    await store.create('Payments');
    await store.openFolder(null);
    await store.create('Payments');
    expect(tree()).toEqual(['Payments', 'Payments 2']);
    expect(filed()).toEqual(['Payments 2/Payments', 'Payments/Payments']);
  });

  it('folders nest, and browsing one closes the open board', async () => {
    await store.createFolder('Payments');
    await store.openFolder(folderId('Payments'));
    await store.createFolder('checkout');
    await store.openFolder(folderId('checkout'));
    await store.create('Flow');
    expect(tree()).toEqual(['Payments', 'Payments/checkout']);
    expect(filed()).toEqual(['checkout/Flow']);
    await store.openFolder(null);
    expect(store.board()).toBeNull();
    expect(store.folder()).toBeNull();
  });

  it('opening a board browses its folder', async () => {
    const b = (await store.create('Flow'))!;
    await store.openFolder(null);
    await store.open(b.id);
    expect(store.folder()).toBe(folderId('Flow'));
  });

  it('saving the open board keeps it filed', async () => {
    const b = (await store.create('Flow'))!;
    store.edit({ type: 'renameBoard', name: 'Flow v2' });
    await store.flush();
    expect(await boardFolder(db, b.id)).toBe(folderId('Flow'));
  });

  const names: { name: string; input: string; want: string[] }[] = [
    { name: 'is trimmed', input: '  Billing ', want: ['Billing'] },
    { name: 'must not be empty', input: '   ', want: ['Payments'] },
  ];
  it.each(names)('a renamed folder $name', async ({ input, want }) => {
    await store.createFolder('Payments');
    await store.renameFolder(folderId('Payments'), input);
    expect(tree()).toEqual(want);
  });
});

describe('removing a folder', () => {
  async function paymentsWithCheckout() {
    await store.createFolder('Payments');
    await store.openFolder(folderId('Payments'));
    await store.createFolder('checkout');
    await store.create('Overview');
    await store.openFolder(folderId('checkout'));
    await store.create('Flow');
  }

  it('takes everything inside, closing the open board, and browses its parent', async () => {
    await paymentsWithCheckout();
    await store.removeFolder(folderId('checkout'));
    expect(tree()).toEqual(['Payments']);
    expect(filed()).toEqual(['Payments/Overview']);
    expect(store.board()).toBeNull();
    expect(store.folder()).toBe(folderId('Payments'));
  });

  it('a whole project leaves no folder or board behind, nor any contents', async () => {
    await paymentsWithCheckout();
    await store.removeFolder(folderId('Payments'));
    expect(tree()).toEqual([]);
    expect(store.boards()).toEqual([]);
    expect(store.folder()).toBeNull();
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM elements`);
    expect(rows[0].n).toBe(0);
  });

  it('keeps a board open that is not inside it', async () => {
    await paymentsWithCheckout();
    await store.createFolder('other');
    const open = store.board()!.id;
    await store.removeFolder(folderId('other'));
    expect(store.board()?.id).toBe(open);
  });
});

describe('copying and moving', () => {
  it('a duplicated folder holds copies of everything, with the unsaved edit', async () => {
    await store.createFolder('Payments');
    await store.openFolder(folderId('Payments'));
    await store.createFolder('checkout');
    await store.openFolder(folderId('checkout'));
    const flow = (await store.createSample('aws'))!;
    store.edit({ type: 'renameBoard', name: 'Flow' });

    const copy = (await store.duplicateFolder(folderId('Payments')))!;
    expect(tree()).toEqual(['Payments', 'Payments (copy)', 'Payments (copy)/checkout', 'Payments/checkout']);
    const copied = store.boards().find((b) => b.id !== flow.id)!;
    expect(store.folders().find((f) => f.id === copied.folderId)?.parentId).toBe(copy);
    expect(copied.name).toBe('Flow');
    const original = (await loadBoard(db, flow.id))!;
    expect(await loadBoard(db, copied.id)).toEqual({ ...original, id: copied.id });
  });

  it('a duplicated board sits beside its original, named as a copy', async () => {
    const b = (await store.create('Flow'))!;
    await store.duplicateBoard(b.id);
    await store.duplicateBoard(b.id);
    expect(filed()).toEqual(['Flow/Flow', 'Flow/Flow (copy)', 'Flow/Flow (copy) 2']);
  });

  it('a moved board takes the browser with it when it is open', async () => {
    await store.createFolder('Archive');
    const b = (await store.create('Flow'))!;
    await store.moveBoard(b.id, folderId('Archive'));
    expect(filed()).toEqual(['Archive/Flow']);
    expect(store.folder()).toBe(folderId('Archive'));
  });

  it('a moved folder takes what it holds with it, and can become a project again', async () => {
    await store.createFolder('Payments');
    await store.createFolder('v2');
    await store.openFolder(null);
    await store.createFolder('Shop');
    await store.openFolder(folderId('v2'));
    await store.createSample('aws');

    await store.moveFolder(folderId('Shop'), folderId('Payments'));
    await store.moveFolder(folderId('v2'), folderId('Shop'));
    expect(tree()).toEqual(['Payments', 'Payments/Shop', 'Shop/v2']);
    expect(filed()).toEqual(['v2/Shop on AWS']);

    await store.moveFolder(folderId('v2'), null);
    expect(tree()).toEqual(['Payments', 'Payments/Shop', 'v2']);
  });

  // It and everything inside would belong to no project, and be seen nowhere.
  it('refuses to move a folder inside itself', async () => {
    await store.createFolder('Payments');
    await store.createFolder('checkout');
    await store.moveFolder(folderId('Payments'), folderId('checkout'));
    expect(tree()).toEqual(['Payments', 'Payments/checkout']);
    expect(store.notice()?.text).toBe('that folder cannot be moved there');
  });

  it('refuses a move into a folder that is gone', async () => {
    const b = (await store.create('Flow'))!;
    await store.moveBoard(b.id, 'nope');
    expect(filed()).toEqual(['Flow/Flow']);
    expect(store.notice()?.text).toBe('that folder no longer exists');
  });
});

// Side by side there would be nothing to tell them apart by.
describe('two folders side by side never share a name', () => {
  const id = (path: string) => store.folders().find((f) => {
    const parent = store.folders().find((p) => p.id === f.parentId);
    return (parent ? `${parent.name}/${f.name}` : f.name) === path;
  })!.id;

  // Two projects, one of them holding a folder named like the other.
  beforeEach(async () => {
    await store.createFolder('Payments');
    await store.createFolder('checkout');
    await store.openFolder(null);
    await store.createFolder('checkout');
    await store.openFolder(null);
  });

  const refused: { name: string; act: () => Promise<unknown>; says: string }[] = [
    { name: 'a new project', act: () => store.createFolder(' Payments '), says: 'A project named "Payments" already exists.' },
    {
      name: 'a new folder',
      act: async () => { await store.openFolder(id('Payments')); await store.createFolder('checkout'); },
      says: 'A folder named "checkout" is already there.',
    },
    { name: 'a rename', act: () => store.renameFolder(id('checkout'), 'Payments'), says: 'A project named "Payments" already exists.' },
    { name: 'a move into a folder', act: () => store.moveFolder(id('checkout'), id('Payments')), says: 'A folder named "checkout" is already there.' },
    { name: 'a move home', act: () => store.moveFolder(id('Payments/checkout'), null), says: 'A project named "checkout" already exists.' },
  ];
  it.each(refused)('refuses $name under a taken name', async ({ act, says }) => {
    await act();
    expect(store.notice()?.text).toBe(says);
    expect(tree()).toEqual(['Payments', 'Payments/checkout', 'checkout']);
  });

  it('lets a folder be renamed to the name it has', async () => {
    await store.renameFolder(id('checkout'), 'checkout');
    expect(store.notice()).toBeNull();
  });
});

it('calls a board a copy only where one of its name already is', async () => {
  await store.createSample('aws');
  await store.openFolder(null);
  await store.createFolder('Payments');
  // Its id is taken by the first project's board; its name is free here.
  expect((await store.createSample('aws'))!.name).toBe('Shop on AWS');
  expect((await store.createSample('aws'))!.name).toBe('Shop on AWS (copy)');
  expect((await store.createSample('aws'))!.name).toBe('Shop on AWS (copy) 2');
});
