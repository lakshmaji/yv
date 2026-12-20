// The board UI end to end under jsdom: real PGlite, the real repo, store and
// simulator (in-process), the DOM-overlay renderer, and only Go faked.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';
import { boardKeydown } from './keyboard';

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

describe('icons and palette groups', () => {
  it('boxes with a catalog icon draw it as an <img>, others keep their badge', async () => {
    await openSample();
    fireEvent.click(card('Shop Platform'));
    await waitFor(() => expect(visible()).toContain('Cognito'));
    const img = card('Cognito').querySelector<HTMLImageElement>('img.glyph');
    expect(img?.getAttribute('src')).toMatch(/aws-amazon-cognito\.svg/);
    expect(card('Notification worker').querySelector('img.glyph')).toBeNull();
    expect(card('Notification worker').querySelector('.node-badge')?.textContent).toBe('WRK');
  });

  const groupNames = () => [...document.querySelectorAll('.palette-provider')].map((b) => b.textContent?.replace(/[▾▸\d]/g, '').trim());
  const itemNames = () => [...document.querySelectorAll('.palette-item .palette-label')].map((n) => n.textContent);

  it('AWS components sit in their own group, which collapses and expands', async () => {
    await openSample();
    expect(groupNames()).toEqual(['AWS', 'Generic']);
    const aws = screen.getByRole('button', { name: /AWS/, expanded: true });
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
    fireEvent.click(screen.getByRole('button', { name: /AWS/, expanded: true }));
    fireEvent.input(screen.getByPlaceholderText(/Search/), { target: { value: 'cognito' } });
    expect(groupNames()).toEqual(['AWS']);
    expect(itemNames()).toEqual(['Cognito']);
    fireEvent.input(screen.getByPlaceholderText(/Search/), { target: { value: '' } });
    // Back to browsing: the collapse the user chose is still there.
    expect(itemNames()).not.toContain('S3');
    fireEvent.click(screen.getByRole('button', { name: /AWS/, expanded: false }));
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
