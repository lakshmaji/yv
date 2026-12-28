// The board UI end to end under jsdom: real PGlite, the real repo, store and
// simulator (in-process), the DOM-overlay renderer, and only Go faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import type { CustomComponent } from '../../types';
import { setCustomComponents } from '../catalog/custom';
import { createBoardStore, type BoardStore, type ComponentBridge } from '../store';
import { setAppMode, setSettingsModalOpen, settingsModalOpen } from '../../store';
import { appKeydown } from '../../lib/appKeys';
import { Show } from 'solid-js';
import BoardWorkspace from './BoardWorkspace';
import { boardKeydown } from './keyboard';

// The app's keys reach Go; nothing here calls it.
vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

let db: BoardDb;
let store: BoardStore;
let active = true;

beforeEach(async () => {
  // jsdom has no 2D context; the surfaces already skip painting without one.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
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
  active = true;
  render(() => <BoardWorkspace store={store} active={() => active} />);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const visible = () =>
  [...document.querySelectorAll<HTMLElement>('.node-card')].map((n) => n.querySelector('.node-name')!.textContent);
const card = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('.node-card')].find((n) => n.querySelector('.node-name')!.textContent === name)!;
const crumbs = () => [...document.querySelectorAll('.crumb')].map((c) => c.textContent);

async function openSample() {
  fireEvent.click(await screen.findByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
}

describe('drill-down', () => {
  it('opens on the top level only', async () => {
    await openSample();
    // Ghosts (the other end of a rolled-up edge) are absent at the top.
    expect(visible().sort()).toEqual(['Customer', 'Email service', 'Payment provider', 'Shop Platform']);
    expect(document.querySelector('[data-renderer="dom-overlay"]')).not.toBeNull();
  });

  // The second click of a double-click used to land on the level just opened,
  // picking an arrow there, or opening a box.
  it('opens once on a double-click, and picks nothing inside', async () => {
    await openSample();
    const at = { clientX: 200, clientY: 150 };
    fireEvent.click(card('Shop Platform'), { ...at, detail: 1 });
    await waitFor(() => expect(visible()).toContain('EKS cluster'));
    fireEvent.click(card('EKS cluster'), { ...at, detail: 2 });
    fireEvent.dblClick(card('EKS cluster'), { ...at, detail: 2 });
    expect(crumbs().slice(1)).toEqual(['Shop Platform']);
    expect(store.selection()).toBeNull();
    // A click of its own, elsewhere, opens as ever.
    fireEvent.click(card('EKS cluster'), { clientX: 400, clientY: 300, detail: 1 });
    await waitFor(() => expect(crumbs().slice(1)).toEqual(['Shop Platform', 'EKS cluster']));
  });

  const path: { click: string; shows: string; crumbs: string[] }[] = [
    { click: 'Shop Platform', shows: 'EKS cluster', crumbs: ['Shop Platform'] },
    { click: 'EKS cluster', shows: 'Orders service', crumbs: ['Shop Platform', 'EKS cluster'] },
    { click: 'Orders service', shows: 'CheckoutHandler', crumbs: ['Shop Platform', 'EKS cluster', 'Orders service'] },
  ];

  it('clicking a box opens it, level by level, down to code', async () => {
    await openSample();
    for (const step of path) {
      fireEvent.click(card(step.click));
      await waitFor(() => expect(visible()).toContain(step.shows));
      expect(crumbs().slice(1)).toEqual(step.crumbs);
      expect(visible()).not.toContain(step.click);
    }
    // A leaf selects instead of opening.
    fireEvent.click(card('CheckoutHandler'));
    expect(store.selection()).toEqual({ kind: 'element', id: 'checkout-handler' });
    expect(store.focus()).toBe('orders');
  });

  it('Escape goes back up one level at a time, and the top crumb goes home', async () => {
    await openSample();
    for (const step of path) fireEvent.click(card(step.click));
    expect(store.focus()).toBe('orders');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.focus()).toBe('eks');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.focus()).toBe('shop');
    fireEvent.click(document.querySelectorAll('.crumb')[0]);
    expect(store.focus()).toBeNull();
    await waitFor(() => expect(visible()).toContain('Customer'));
  });

  it('with an arrow selected, Escape first lets go of it and stays on the level', async () => {
    await openSample();
    for (const step of path) fireEvent.click(card(step.click));
    const r = store.board()!.relations.find((x) => x.from === 'checkout-handler')!;
    store.setSelection({ kind: 'relation', id: r.id });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.selection()).toBeNull();
    expect(store.focus()).toBe('orders');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.focus()).toBe('eks');
  });
});

describe('replay controls', () => {
  async function runCheckout() {
    await openSample();
    fireEvent.click(screen.getByText('▶ Run'));
    await waitFor(() => expect(store.trace()).not.toBeNull());
    return store.trace()!.frames.length;
  }

  it('step, jump, pause and resume drive the timeline', async () => {
    const n = await runCheckout();
    expect(n).toBeGreaterThan(5);
    const cursor = () => store.timeline().cursor;
    fireEvent.click(screen.getByLabelText('First frame'));
    expect(cursor()).toBe(0);
    fireEvent.click(screen.getByLabelText('Step forward'));
    fireEvent.click(screen.getByLabelText('Step forward'));
    expect(cursor()).toBe(2);
    fireEvent.click(screen.getByLabelText('Step back'));
    expect(cursor()).toBe(1);
    fireEvent.click(screen.getByLabelText('Last frame'));
    expect(cursor()).toBe(n - 1);
    fireEvent.click(screen.getByLabelText('First frame'));
    fireEvent.click(screen.getByLabelText('Play'));
    expect(store.timeline().playing).toBe(true);
    fireEvent.click(screen.getByLabelText('Pause'));
    expect(store.timeline().playing).toBe(false);
  });

  // Space on a focused control is that control's own activation; anywhere
  // else on the board it plays and pauses.
  const spaces: { name: string; target: () => Element; toggles: boolean }[] = [
    { name: 'a panel toggle', target: () => screen.getByRole('button', { name: /^Hide the inspector/ }), toggles: false },
    { name: 'the legend toggle', target: () => document.querySelector('.legend-toggle')!, toggles: false },
    { name: 'a role=button control', target: () => document.querySelector('.board-canvas')!.appendChild(Object.assign(document.createElement('div'), { role: 'button' })), toggles: false },
    { name: 'the canvas', target: () => document.querySelector('.board-canvas')!, toggles: true },
    { name: 'the page', target: () => document.body, toggles: true },
  ];
  it.each(spaces)('Space on $name toggles playback=$toggles', async ({ target, toggles }) => {
    await runCheckout();
    const el = target();
    expect(el).toBeTruthy();
    const playing = store.timeline().playing;
    // fireEvent returns false when the default (a button's activation) was prevented.
    expect(fireEvent.keyDown(el, { key: ' ' })).toBe(!toggles);
    expect(store.timeline().playing).toBe(toggles ? !playing : playing);
  });

  it('clicking a frame in the log jumps to it and shows its packet', async () => {
    await runCheckout();
    const rows = document.querySelectorAll('.frame-log li');
    fireEvent.click(rows[3]);
    expect(store.timeline().cursor).toBe(3);
    expect(document.querySelector('.packet-inspector')?.textContent).not.toBe('');
  });
});

describe('keyboard', () => {
  it('ignores keys while the tab is hidden', async () => {
    await openSample();
    fireEvent.click(card('Shop Platform'));
    active = false;
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(store.focus()).toBe('shop');
  });

  it('ignores keys typed into a field', async () => {
    await openSample();
    fireEvent.click(card('Shop Platform'));
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(store.focus()).toBe('shop');
    input.remove();
  });

  // Discovery's dialogs stay mounted behind this tab, where nothing shows them.
  it('works with a dialog left open behind the Commands tab', async () => {
    setAppMode('board');
    onTestFinished(() => {
      setAppMode('commands');
      document.getElementById('main')?.remove();
    });
    await openSample();
    fireEvent.click(card('Shop Platform'));
    await waitFor(() => expect(store.focus()).toBe('shop'));
    document.body.insertAdjacentHTML('beforeend', '<main id="main"><div class="modal-overlay"></div></main>');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(store.focus()).toBeNull());
  });

  const cases: { name: string; key: KeyboardEventInit; handled: boolean }[] = [
    { name: 'space without a trace', key: { key: ' ' }, handled: false },
    { name: 'arrow without a trace', key: { key: 'ArrowRight' }, handled: false },
    { name: 'undo', key: { key: 'z', metaKey: true }, handled: true },
    { name: 'redo', key: { key: 'z', metaKey: true, shiftKey: true }, handled: true },
    { name: 'delete in view mode', key: { key: 'Delete' }, handled: false },
    { name: 'escape at the top', key: { key: 'Escape' }, handled: false },
  ];
  it.each(cases)('$name → handled=$handled', async ({ key, handled }) => {
    await openSample();
    expect(boardKeydown(store, new KeyboardEvent('keydown', key))).toBe(handled);
  });

  // The search can be open over the board, its field without the focus.
  it('leaves the board alone while the search is open over it', async () => {
    await openSample();
    store.setMode('edit');
    fireEvent.click(card('Email service'));
    document.body.insertAdjacentHTML('beforeend', '<div id="spotlight-overlay"></div>');
    onTestFinished(() => document.getElementById('spotlight-overlay')?.remove());
    fireEvent.keyDown(document.body, { key: 'Delete' });
    expect(store.board()?.elements.some((el) => el.name === 'Email service')).toBe(true);
  });

  // With the app's own keys listening first, as in the app.
  it('⌘B folds the boards and components away, and back', async () => {
    setAppMode('board');
    document.addEventListener('keydown', appKeydown, true);
    onTestFinished(() => {
      document.removeEventListener('keydown', appKeydown, true);
      setAppMode('commands');
    });
    await openSample();
    const view = () => document.querySelector('.board-view')!.classList.contains('collapse-left');
    fireEvent.keyDown(document, { key: 'b', metaKey: true });
    expect(view()).toBe(true);
    fireEvent.keyDown(document, { key: 'b', metaKey: true });
    expect(view()).toBe(false);
  });

  it('Delete removes the selected box in edit mode, and ⌘Z brings it back', async () => {
    await openSample();
    store.setMode('edit');
    fireEvent.click(card('Email service'));
    fireEvent.keyDown(document, { key: 'Delete' });
    await waitFor(() => expect(visible()).not.toContain('Email service'));
    fireEvent.keyDown(document, { key: 'z', metaKey: true });
    await waitFor(() => expect(visible()).toContain('Email service'));
  });
});

describe('header', () => {
  it('is one bar over all three columns, holding the crumbs and the tools', async () => {
    await openSample();
    const header = document.querySelector('.board-view > .board-header')!;
    expect(header.querySelector('.header-trail > .crumbs')).not.toBeNull();
    expect(header.querySelector('.board-toolbar')).not.toBeNull();
    expect(document.querySelectorAll('.board-header')).toHaveLength(1);
  });
});

describe('renderer', () => {
  afterEach(() => {
    delete (HTMLCanvasElement.prototype as { content?: string }).content;
  });

  it('draws into the canvas when the webview has HTML-in-Canvas', async () => {
    // What Chromium 157+ exposes: a reflected `content` attribute on <canvas>.
    Object.defineProperty(HTMLCanvasElement.prototype, 'content', {
      configurable: true,
      get(this: HTMLCanvasElement) { return this.getAttribute('content'); },
    });
    await openSample();
    const surface = document.querySelector('canvas[data-renderer="html-in-canvas"]')!;
    expect(surface).not.toBeNull();
    // The boxes are drawable children of the canvas, and still live HTML.
    expect(surface.querySelectorAll('.node-card')).toHaveLength(4);
    fireEvent.click(card('Shop Platform'));
    expect(store.focus()).toBe('shop');
  });
});

describe('board list', () => {
  const nameInList = (name: string) => [...document.querySelectorAll('.board-item-name')].some((n) => n.textContent === name);

  const cases: { name: string; how: 'pencil' | 'double-click'; finish: 'Enter' | 'blur' }[] = [
    { name: 'pencil + Enter', how: 'pencil', finish: 'Enter' },
    { name: 'double-click + blur', how: 'double-click', finish: 'blur' },
  ];
  it.each(cases)('renames a board with $name', async ({ how, finish }) => {
    await openSample();
    const item = document.querySelector<HTMLElement>('.board-item')!;
    if (how === 'pencil') fireEvent.click(screen.getByLabelText('Rename Shop on AWS'));
    else fireEvent.dblClick(item);
    const input = screen.getByLabelText<HTMLInputElement>('New board name');
    fireEvent.input(input, { target: { value: 'My shop' } });
    if (finish === 'Enter') fireEvent.keyDown(input, { key: 'Enter' });
    else fireEvent.blur(input);
    await waitFor(() => expect(nameInList('My shop')).toBe(true));
    expect(store.board()?.name).toBe('My shop');
    // The list shows the open board's live name at once; wait for the rename
    // to reach the database and the stored list too, so nothing is still
    // writing when the test closes the database.
    await waitFor(() => expect(store.boards().map((b) => b.name)).toEqual(['My shop']));
  });

  it('Escape cancels a rename', async () => {
    await openSample();
    fireEvent.click(screen.getByLabelText('Rename Shop on AWS'));
    const input = screen.getByLabelText<HTMLInputElement>('New board name');
    fireEvent.input(input, { target: { value: 'Nope' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(nameInList('Shop on AWS')).toBe(true);
    expect(store.board()?.name).toBe('Shop on AWS');
    await store.flush();
    expect(store.boards().map((b) => b.name)).toEqual(['Shop on AWS']);
  });

  it('opens the chat sample from the empty list', async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chat app sample' }));
    await waitFor(() => expect(store.board()?.name).toBe('Chat app'));
    expect(visible()).toContain('Chat Platform');
  });
});

describe('a box\'s C4 level', () => {
  const styles: ('card' | 'icon')[] = ['card', 'icon'];
  it.each(styles)('is not printed on a %s, only in its tooltip and the inspector', async (style) => {
    await openSample();
    store.edit({ type: 'setNodeStyle', style });
    const card = document.querySelector<HTMLElement>('.node-card:not(.node-group)')!;
    const el = store.hierarchy().byId.get(card.dataset.nodeId!)!;
    expect(card.querySelector('.node-level')).toBeNull();
    expect(card.title).toBe(`${el.name} · ${el.level}`);
    fireEvent.click(card);
    store.setSelection({ kind: 'element', id: el.id });
    await waitFor(() => expect(document.querySelector('.inspector-level')?.textContent).toBe(el.level));
  });
});

describe('icons and palette groups', () => {
  it('boxes with a catalog icon draw it as an <img>, others keep their badge', async () => {
    await openSample();
    fireEvent.click(card('Shop Platform'));
    await waitFor(() => expect(visible()).toContain('Cognito'));
    const img = card('Cognito').querySelector<HTMLImageElement>('img.glyph');
    expect(img?.getAttribute('src')).toMatch(/aws\.cognito\.svg/);
    expect(card('Notification worker').querySelector('img.glyph')).toBeNull();
    expect(card('Notification worker').querySelector('.node-badge')?.textContent).toBe('WRK');
  });

  const groupNames = () => [...document.querySelectorAll('.palette .palette-provider')].map((b) => b.textContent?.replace(/[▾▸\d]/g, '').trim());
  const itemNames = () => [...document.querySelectorAll('.palette-item .palette-label')].map((n) => n.textContent);
  // Scoped to the palette: the project the sample is filed in is named "AWS shop".
  const awsGroup = (expanded: boolean) =>
    within(document.querySelector<HTMLElement>('.palette')!).getByRole('button', { name: /AWS/, expanded });

  it('AWS components sit in their own group, which collapses and expands', async () => {
    await openSample();
    expect(groupNames()).toEqual(['AWS', 'Kubernetes', 'Generic', 'Tech stack']);
    const aws = awsGroup(true);
    expect(itemNames()).toContain('S3');
    fireEvent.click(aws);
    expect(aws.getAttribute('aria-expanded')).toBe('false');
    expect(itemNames()).not.toContain('S3');
    expect(itemNames()).toContain('Redis'); // Generic is untouched
    fireEvent.click(aws);
    expect(itemNames()).toContain('S3');
  });

  it('a search shows only matching groups, even a collapsed one', async () => {
    await openSample();
    fireEvent.click(awsGroup(true));
    fireEvent.input(screen.getByPlaceholderText(/Search/), { target: { value: 'cognito' } });
    expect(groupNames()).toEqual(['AWS']);
    expect(itemNames()).toEqual(['Cognito']);
    fireEvent.input(screen.getByPlaceholderText(/Search/), { target: { value: '' } });
    // Back to browsing: the collapse the user chose is still there.
    expect(itemNames()).not.toContain('S3');
    fireEvent.click(awsGroup(false));
  });
});

describe('box style toggle', () => {
  const style = () => document.querySelector('.node-card')?.getAttribute('data-style');

  it('switches every box between cards and icons, is undoable, and is saved', async () => {
    await openSample();
    expect(style()).toBe('card');
    fireEvent.click(screen.getByRole('button', { name: /Icons/ }));
    expect(style()).toBe('icon');
    expect(screen.getByRole('button', { name: /Icons/ }).getAttribute('aria-pressed')).toBe('true');
    // The icon is drawn large, with the name underneath.
    fireEvent.click(card('Shop Platform'));
    await waitFor(() => expect(visible()).toContain('Cognito'));
    expect(card('Cognito').querySelector('img.glyph-lg')).not.toBeNull();

    await store.flush();
    expect((await loadBoard(db, store.board()!.id))!.nodeStyle).toBe('icon');

    fireEvent.keyDown(document, { key: 'z', metaKey: true });
    expect(style()).toBe('card');
    await store.flush();
    expect((await loadBoard(db, store.board()!.id))!.nodeStyle).toBeUndefined();
  });
});

describe("the user's own components", () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  let list: CustomComponent[];
  let exported: number;
  let pickError = '';

  const bridge: ComponentBridge = {
    async ListBoardComponents() {
      return list.map((c) => ({ ...c, iconUrl: c.icon ? PNG : undefined }));
    },
    async SaveBoardComponent(c) {
      if (c.kind === 'person' && !c.icon) return 'component: a person needs a picture\ncomponent: second reason';
      list = [...list.filter((x) => x.id !== c.id), c];
      return '';
    },
    async DeleteBoardComponent(id) {
      list = list.filter((x) => x.id !== id);
      return '';
    },
    async PickBoardComponentIcon() {
      return pickError ? { error: pickError } : { icon: 'a'.repeat(64) + '.png', url: PNG };
    },
  };

  // Remount with a store that has Go's component store behind it.
  beforeEach(async () => {
    cleanup();
    store.dispose();
    list = [];
    exported = 0;
    pickError = '';
    store = createBoardStore({
      db,
      persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
      sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
      bridge: { ImportBoard: async () => ({}), ExportBoard: async () => { exported++; return ''; } },
      components: bridge,
      saveDelayMs: 60_000,
    });
    await store.refresh();
    render(() => <BoardWorkspace store={store} active={() => true} />);
  });
  afterEach(() => setCustomComponents([]));

  const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  const palette = () => document.querySelector<HTMLElement>('.palette')!;

  async function makeLedger() {
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(field('Name'), { target: { value: 'Ledger DB' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'db' } });
    fireEvent.click(screen.getByRole('button', { name: 'Choose image…' }));
    await waitFor(() => expect(document.querySelector('.ce-icon img')?.getAttribute('src')).toBe(PNG));
    fireEvent.click(screen.getByRole('button', { name: 'Add to palette' }));
    await waitFor(() => expect(document.querySelector('.component-editor')).toBeNull());
  }

  it('makes one, which sits first in the palette with its picture and places like any other', async () => {
    await openSample();
    expect(screen.getByRole('button', { name: /My components/ })).toBeTruthy();
    await makeLedger();
    expect(list[0]).toMatchObject({ id: 'ledger-db', label: 'Ledger DB', kind: 'db', icon: 'a'.repeat(64) + '.png' });
    expect(list[0]).not.toHaveProperty('iconUrl');

    const item = within(palette()).getByRole('button', { name: 'Ledger DB' });
    expect(item.closest('[data-provider]')?.getAttribute('data-provider')).toBe('custom');
    expect(item.querySelector('img.glyph')?.getAttribute('src')).toBe(PNG);

    fireEvent.click(item);
    await waitFor(() => expect(visible()).toContain('Ledger DB'));
    expect(card('Ledger DB').querySelector('img.glyph')?.getAttribute('src')).toBe(PNG);
  });

  // An emptied latency kept the number it had.
  it('saves an emptied latency as none', async () => {
    await openSample();
    await makeLedger();
    for (const [typed, stored] of [['20', 20], ['', 0]] as const) {
      fireEvent.click(screen.getByRole('button', { name: 'Edit Ledger DB' }));
      fireEvent.input(field('Latency (ms)'), { target: { value: typed } });
      // What pressing Save does first.
      fireEvent.blur(field('Latency (ms)'));
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(document.querySelector('.component-editor')).toBeNull());
      expect(list[0].latencyMs).toBe(stored);
    }
  });

  it('shows every reason Go refused a save, and a refused picture', async () => {
    await openSample();
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(field('Name'), { target: { value: 'Someone' } });
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'person' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to palette' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('a person needs a picture'));
    expect(screen.getByRole('alert').textContent).toContain('second reason');
    pickError = 'the SVG contains <script>, which icons may not';
    fireEvent.click(screen.getByRole('button', { name: 'Choose image…' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('<script>'));
    expect(list).toEqual([]);
  });

  it('Escape closes the editor without leaving the level behind it', async () => {
    setAppMode('board');
    onTestFinished(() => { setAppMode('commands'); });
    await openSample();
    fireEvent.click(card('Shop Platform'));
    await waitFor(() => expect(store.focus()).toBe('shop'));
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    // The board listens on document, the dialog on window: both see this.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(document.querySelector('.component-editor')).toBeNull();
    expect(store.focus()).toBe('shop');
  });

  it('starts on the name, and gives the focus back once closed', async () => {
    setAppMode('board');
    await openSample();
    const add = screen.getByRole('button', { name: '+ New component' });
    add.focus();
    fireEvent.click(add);
    await Promise.resolve();
    expect(document.activeElement).toBe(field('Name'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.activeElement).toBe(add);
  });

  // A behaviour script typed here was lost to one stray Escape.
  it('asks before Escape drops what was typed into it', async () => {
    setAppMode('board');
    await openSample();
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(field('Name'), { target: { value: 'Ledger DB' } });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByRole('alertdialog', { name: 'Discard changes?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(document.querySelector('.component-editor')).toBeNull();
    expect(list).toEqual([]);
    setAppMode('commands');
  });

  // Each Escape asked about the editor underneath, out of sight, and the
  // dialog on top stayed.
  it('lets Escape close an app dialog drawn over the editor', async () => {
    setAppMode('board');
    document.addEventListener('keydown', appKeydown);
    onTestFinished(() => {
      document.removeEventListener('keydown', appKeydown);
      setSettingsModalOpen(false);
      setAppMode('commands');
    });
    await openSample();
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(field('Name'), { target: { value: 'Ledger DB' } });
    setSettingsModalOpen(true);
    // Drawn after the board, as Settings is.
    render(() => <Show when={settingsModalOpen()}><div class="modal-overlay" /></Show>);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(settingsModalOpen()).toBe(false);
    expect(screen.queryByRole('alertdialog', { name: 'Discard changes?' })).toBeNull();
    expect(field('Name').value).toBe('Ledger DB');
  });

  // The board stays mounted behind the Commands tab, and so do its dialogs.
  it('leaves the editor alone while another tab hides the board', async () => {
    setAppMode('board');
    onTestFinished(() => { setAppMode('commands'); });
    await openSample();
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(field('Name'), { target: { value: 'Ledger DB' } });
    setAppMode('commands');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect((field('Name') as HTMLInputElement).value).toBe('Ledger DB');
  });

  it('deleting says which boards use it; the boxes stay, without the picture', async () => {
    await openSample();
    await makeLedger();
    fireEvent.click(within(palette()).getByRole('button', { name: 'Ledger DB' }));
    await waitFor(() => expect(visible()).toContain('Ledger DB'));

    fireEvent.click(screen.getByRole('button', { name: 'Edit Ledger DB' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete…' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Shop on AWS: 1 box/));
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(document.querySelector('.component-editor')).toBeNull());

    expect(within(palette()).queryByRole('button', { name: 'Ledger DB' })).toBeNull();
    expect(card('Ledger DB').querySelector('img.glyph')).toBeNull();
    expect(card('Ledger DB').querySelector('.node-badge')).not.toBeNull();
  });

  it('export warns when the board uses one, and only then', async () => {
    await openSample();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    await waitFor(() => expect(exported).toBe(1));
    expect(document.querySelector('.export-warning')).toBeNull();

    await makeLedger();
    fireEvent.click(within(palette()).getByRole('button', { name: 'Ledger DB' }));
    // WebKit leaves the focus where it was when a button is clicked, so typing
    // would go on into the field behind the dialog.
    setAppMode('board');
    onTestFinished(() => { setAppMode('commands'); });
    const behind = field('Name');
    behind.focus();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    const dialog = await screen.findByRole('dialog', { name: /Export with your own components/ });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(dialog.textContent).toContain('Ledger DB');
    // One a dialog over this has taken is not for this one.
    const taken = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    taken.preventDefault();
    window.dispatchEvent(taken);
    expect(document.querySelector('.export-warning')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(exported).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Export anyway' }));
    await waitFor(() => expect(exported).toBe(2));
  });
});

describe('collapsible panels', () => {
  const shown = () => ({
    left: !document.querySelector<HTMLElement>('.board-side')!.hidden,
    right: !document.querySelector<HTMLElement>('.inspector')!.hidden,
    bottom: !!document.querySelector('.replay-dock'),
  });
  const toggle = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  const cases: { name: string; clicks: RegExp[]; want: { left: boolean; right: boolean; bottom: boolean } }[] = [
    { name: 'all shown by default', clicks: [], want: { left: true, right: true, bottom: true } },
    { name: 'hide the left panel', clicks: [/Hide the boards and components/], want: { left: false, right: true, bottom: true } },
    { name: 'hide the inspector', clicks: [/Hide the inspector/], want: { left: true, right: false, bottom: true } },
    { name: 'hide the replay panel', clicks: [/Hide the replay panel/], want: { left: true, right: true, bottom: false } },
    { name: 'hide all three', clicks: [/Hide the boards/, /Hide the inspector/, /Hide the replay/], want: { left: false, right: false, bottom: false } },
    { name: 'hide then show again', clicks: [/Hide the inspector/, /Show the inspector/], want: { left: true, right: true, bottom: true } },
  ];
  it.each(cases)('$name', async ({ clicks, want }) => {
    await openSample();
    for (const c of clicks) toggle(c);
    expect(shown()).toEqual(want);
  });

  it('the replay dock is one row until there is a run', async () => {
    await openSample();
    expect(document.querySelector('.replay-dock .dock-body')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Step forward' })).toBeNull();
    expect(screen.getByText('Run a workflow to replay it here.')).toBeTruthy();
    fireEvent.click(screen.getByText('▶ Run'));
    await waitFor(() => expect(store.trace()).not.toBeNull());
    expect(document.querySelectorAll('.replay-dock .frame-log li').length).toBeGreaterThan(5);
    expect(screen.getByRole('button', { name: 'Step forward' })).toBeTruthy();
    expect(screen.queryByText('Run a workflow to replay it here.')).toBeNull();
  });

  it('a folded replay panel is gone, play controls and all, and comes back as it was', async () => {
    await openSample();
    fireEvent.click(screen.getByText('▶ Run'));
    await waitFor(() => expect(store.trace()).not.toBeNull());
    const workflow = store.activeWorkflow();
    toggle(/Hide the replay panel/);
    expect(document.querySelector('.replay-dock')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Step forward' })).toBeNull();
    toggle(/Show the replay panel/);
    expect(screen.getByRole('button', { name: 'Step forward' })).toBeTruthy();
    expect(store.activeWorkflow()).toBe(workflow);
  });

  it('a folded inspector keeps an unsaved JSON draft and its error', async () => {
    await openSample();
    store.setSelection({ kind: 'element', id: 'customer' });
    // Not by label: the error is shown inside the label, which changes its text.
    const field = () => document.querySelector<HTMLTextAreaElement>('.inspector .json-field')!;
    fireEvent.focus(field());
    fireEvent.input(field(), { target: { value: '{"tier": ' } });
    // Pressing the toggle takes focus from the field, which tries to commit it.
    fireEvent.blur(field());
    toggle(/Hide the inspector/);
    toggle(/Show the inspector/);
    expect(field().value).toBe('{"tier": ');
    expect(document.querySelector('.inspector .field-error')).not.toBeNull();
  });

  // The inspector stays mounted, so its fields must belong to one element:
  // a draft left on Customer must not show up on — or be committed to — the
  // next element picked, even one whose props are just as empty.
  it('a JSON draft and its error stay with their element', async () => {
    await openSample();
    store.setSelection({ kind: 'element', id: 'customer' });
    const field = () => document.querySelector<HTMLTextAreaElement>('.inspector .json-field')!;
    fireEvent.focus(field());
    fireEvent.input(field(), { target: { value: '{"tier": ' } });
    fireEvent.blur(field());
    expect(document.querySelector('.inspector .field-error')).not.toBeNull();
    store.setSelection({ kind: 'element', id: 'shop' });
    expect(field().value).toBe('');
    expect(document.querySelector('.inspector .field-error')).toBeNull();
    fireEvent.focus(field());
    fireEvent.blur(field());
    expect(store.board()!.elements.find((e) => e.id === 'shop')!.props).toBeUndefined();
  });

  it('a replay panel unfolded after a jump scrolls to the current frame', async () => {
    await openSample();
    await store.runWorkflow(store.activeWorkflow()!);
    const frames = store.trace()!.frames.length;
    expect(frames).toBeGreaterThan(10);
    toggle(/Hide the replay panel/);
    store.replay({ type: 'jumpTo', index: frames - 1 });
    // jsdom has no scrollIntoView; record what asks to be scrolled to.
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
    try {
      toggle(/Show the replay panel/);
      const rows = document.querySelectorAll('.frame-log li');
      expect(rows[frames - 1].classList.contains('current')).toBe(true);
      expect(scrolled).toContain(rows[frames - 1]);
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('the boards list comes back when no board is open', async () => {
    await openSample();
    toggle(/Hide the boards and components/);
    await store.close();
    await waitFor(() => expect(document.querySelector<HTMLElement>('.board-side')!.hidden).toBe(false));
  });

  it('toggle buttons say whether their panel is shown', async () => {
    await openSample();
    const btn = screen.getByRole('button', { name: /Hide the inspector/ });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(screen.getByRole('button', { name: /Show the inspector/ }).getAttribute('aria-pressed')).toBe('false');
  });
});
