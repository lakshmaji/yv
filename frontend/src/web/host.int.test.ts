// The web adapter end to end: the Go rules compiled to WebAssembly, the real
// board store and PGlite. Only the browser (storage, pickers, confirm) is
// faked.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { bootBoard } from '../board/bootstrap';
import type { BoardStore } from '../board/store';
import type { CustomComponent } from '../types';
import { CODE_WARNING, createWebHost, type WebHostDeps } from './host';
import { createRules, type Rules } from './rules';
import { BUILD_TIMEOUT, buildRules } from './rules.testkit';
import type { KeyValueStore } from './storage';

let rules: Rules;
beforeAll(async () => {
  const call = await buildRules();
  rules = createRules(async () => call);
}, BUILD_TIMEOUT);

let store: BoardStore | undefined;
afterEach(() => {
  store?.dispose();
  store = undefined;
});

const memory = (values: Map<string, unknown>): KeyValueStore => ({
  get: async <T>(key: string) => values.get(key) as T | undefined,
  set: async (key, value) => void values.set(key, structuredClone(value)),
  delete: async (key) => void values.delete(key),
  keys: async () => [...values.keys()],
});

function setup(o: { file?: File; answer?: boolean; values?: Map<string, unknown> } = {}) {
  const values = o.values ?? new Map<string, unknown>();
  const browser = { file: o.file ?? null, saved: [] as { name: string; text: string }[], asked: [] as string[] };
  const deps: WebHostDeps = {
    store: memory(values),
    rules,
    pickFile: async () => browser.file,
    saveFile: async (name, text) => {
      browser.saved.push({ name, text });
      return name;
    },
    confirm: (message) => {
      browser.asked.push(message);
      return o.answer ?? true;
    },
    now: () => 1_700_000_000_000,
  };
  return { host: createWebHost(deps), deps, values, browser };
}

const BOARD = 'id: b\nname: Shop\nversion: 1\nelements:\n  - {id: a, level: context, name: A}\nrelations: []\n';
const WITH_CODE = `${BOARD}transforms:\n  - {id: t1, script: "return packet"}\n`;
const yaml = (text: string) => new File([text], 'shop.yaml');

describe('importing a board file', () => {
  it.each<{ name: string; text?: string; answer?: boolean; board?: string; errors?: RegExp; asked: string[] }>([
    { name: 'a valid board comes back with its file name', text: BOARD, board: 'Shop', asked: [] },
    { name: 'the Go rules refuse an unknown key', text: `${BOARD}shadow: true\n`, errors: /unknown field "shadow"/, asked: [] },
    { name: 'a file over the limit is refused', text: '#'.repeat(4194305), errors: /limit 4194304/, asked: [] },
    { name: 'a board with code is asked about', text: WITH_CODE, board: 'Shop', asked: [CODE_WARNING] },
    { name: 'declining one imports nothing', text: WITH_CODE, answer: false, asked: [CODE_WARNING] },
    { name: 'cancelling the picker is not an error', asked: [] },
  ])('$name', async ({ text, answer, board, errors, asked }) => {
    const t = setup({ file: text === undefined ? undefined : yaml(text), answer });
    const res = await t.host.ImportBoard();
    expect(res.board?.name).toBe(board);
    expect(res.errors?.join('\n') ?? '').toMatch(errors ?? /^$/);
    expect(t.browser.asked).toEqual(asked);
    if (board) expect(res.path).toBe('shop.yaml');
  });
});

describe('a board in the browser', () => {
  it('exports to a file that imports back, under a new id', async () => {
    const t = setup();
    store = await bootBoard(t.host);
    await store.createSample();
    await store.exportCurrent();
    const [file] = t.browser.saved;
    expect(file.name).toMatch(/\.board\.yaml$/);

    t.browser.file = new File([file.text], file.name);
    await store.importFile();
    expect(store.notice()?.text).toMatch(/^imported /);
    expect(new Set(store.boards().map((b) => b.id)).size).toBe(2);
  });

  it('knows when a change has not been stored yet', async () => {
    const t = setup();
    store = await bootBoard(t.host);
    await store.createSample();
    await store.flush();
    expect(store.unsaved()).toBe(false);

    store.edit({ type: 'renameBoard', name: 'Renamed' });
    expect(store.unsaved()).toBe(true);
    await store.flush();
    expect(store.unsaved()).toBe(false);
  });

  it('is still there after a reload', async () => {
    const t = setup();
    store = await bootBoard(t.host);
    await store.create('Mine');
    await store.flush();
    store.dispose();

    store = await bootBoard(createWebHost(t.deps));
    expect(store.boards().map((b) => b.name)).toEqual(['Mine']);
  });
});

describe('a first visit', () => {
  it.each<{ name: string; stored?: string; empty?: () => Promise<string>; data: string }>([
    { name: 'starts from the prepared database', empty: async () => 'ready', data: 'ready' },
    { name: 'never takes it over one that is stored', stored: 'mine', empty: async () => 'ready', data: 'mine' },
    { name: 'makes its own when the prepared one cannot be had', empty: () => Promise.reject(new Error('offline')), data: '' },
    { name: 'makes its own when there is none', data: '' },
  ])('$name', async ({ stored, empty, data }) => {
    const t = setup({ values: new Map(stored === undefined ? [] : [['snapshot', stored]]) });
    const host = createWebHost({ ...t.deps, emptyDatabase: empty });
    expect(await host.LoadBoardSnapshot()).toEqual({ data });
  });
});

describe('the stored database', () => {
  it.each<{ name: string; before?: string; notice: RegExp; after: [string, unknown][] }>([
    {
      name: 'is moved aside under the time, never dropped',
      before: 'old',
      notice: /kept in this browser as snapshot\.corrupt-1700000000/,
      after: [['snapshot.corrupt-1700000000', 'old']],
    },
    { name: 'has nothing to move when there is none', notice: /^$/, after: [] },
  ])('$name', async ({ before, notice, after }) => {
    const t = setup({ values: new Map(before === undefined ? [] : [['snapshot', before]]) });
    expect(await t.host.SetAsideBoardSnapshot('newer schema')).toMatch(notice);
    expect([...t.values]).toEqual(after);
  });

  it('asks the browser to keep it, once', async () => {
    const t = setup();
    let asked = 0;
    const host = createWebHost({ ...t.deps, persist: () => asked++ });
    expect(await host.SaveBoardSnapshot('one')).toBe('ok');
    expect(await host.SaveBoardSnapshot('two')).toBe('ok');
    expect(asked).toBe(1);
  });

  it('reports a save the browser refuses', async () => {
    const t = setup();
    const full = { ...t.deps.store, set: () => Promise.reject(new Error('quota exceeded')) };
    expect(await createWebHost({ ...t.deps, store: full }).SaveBoardSnapshot('x')).toBe('error: quota exceeded');
  });

  it('does not open over one it could not read', async () => {
    const t = setup();
    const broken = { ...t.deps.store, get: () => Promise.reject(new Error('storage is blocked')) };
    await expect(createWebHost({ ...t.deps, store: broken }).LoadBoardSnapshot()).rejects.toThrow('storage is blocked');
  });
});

const component = (over: Partial<CustomComponent> = {}): CustomComponent => ({
  id: 'billing',
  label: 'Billing',
  kind: 'service',
  level: 'container',
  ...over,
});
const PNG = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'logo.png');
const PNG_NAME = '4c4b6a3be1314ab86138bef4314dde022e600960d8689a2c8f8631802d20dab6.png';

describe('your own components', () => {
  it.each<{ name: string; file: File; icon?: string; error?: RegExp }>([
    { name: 'an image is stored under its hash', file: PNG, icon: PNG_NAME },
    { name: 'a script in an SVG is refused', file: new File(['<svg><script/></svg>'], 'x.svg'), error: /<script>/ },
    { name: 'a large image is refused unread', file: new File([new Uint8Array(524289)], 'big.png'), error: /limit is 512 KB/ },
  ])('$name', async ({ file, icon, error }) => {
    const t = setup({ file });
    const picked = await t.host.PickBoardComponentIcon();
    expect(picked.icon).toBe(icon);
    expect(picked.error ?? '').toMatch(error ?? /^$/);
    expect(t.values.has(`icon:${PNG_NAME}`)).toBe(icon !== undefined);
  });

  it('are saved, listed with their icon, and deleted with it', async () => {
    const t = setup({ file: PNG });
    await t.host.PickBoardComponentIcon();
    expect(await t.host.SaveBoardComponent(component({ icon: PNG_NAME }))).toBe('');
    expect(await t.host.ListBoardComponents()).toEqual([
      expect.objectContaining({ id: 'billing', iconUrl: 'data:image/png;base64,iVBORw0KGgo=' }),
    ]);

    expect(await t.host.DeleteBoardComponent('billing')).toBe('');
    expect(await t.host.ListBoardComponents()).toEqual([]);
    expect(t.values.has(`icon:${PNG_NAME}`)).toBe(false);
  });

  it.each<{ name: string; over: Partial<CustomComponent>; reason: RegExp }>([
    { name: 'an unknown kind', over: { kind: 'spaceship' as never }, reason: /kind "spaceship"/ },
    { name: 'an icon that was never stored', over: { icon: PNG_NAME }, reason: /is not stored/ },
  ])('are refused for $name, with the Go reason', async ({ over, reason }) => {
    const t = setup();
    expect(await t.host.SaveBoardComponent(component(over))).toMatch(reason);
    expect(t.values.has('components')).toBe(false);
  });

  it('keeps both of two saves made at once', async () => {
    const t = setup();
    await Promise.all([
      t.host.SaveBoardComponent(component({ id: 'b', label: 'B' })),
      t.host.SaveBoardComponent(component({ id: 'a', label: 'A' })),
    ]);
    expect((await t.host.ListBoardComponents()).map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('keeps an icon one tab has picked when another tab opens', async () => {
    const first = setup({ file: PNG });
    await first.host.PickBoardComponentIcon();
    const second = createWebHost(first.deps);
    // Queued behind anything the second tab does as it starts.
    await second.DeleteBoardComponent('none');
    expect(await first.host.SaveBoardComponent(component({ icon: PNG_NAME }))).toBe('');
  });
});
