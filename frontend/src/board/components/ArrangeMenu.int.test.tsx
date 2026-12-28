// The Arrange menu, the colour legend and a connection's colour, end to end
// under jsdom: real PGlite, store and DOM-overlay renderer; only Go is faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { BoardLayout, EdgeStyle } from '../../types';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
import { FAMILIES, protocolColor } from '../render/colors';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

let db: BoardDb;
let store: BoardStore;

beforeEach(async () => {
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
  render(() => <BoardWorkspace store={store} active={() => true} />);
  fireEvent.click(await screen.findByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()?.elements.length).toBeGreaterThan(0));
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const menuButton = () => screen.getByRole('button', { name: 'Arrange ▾' });
/** Opens the menu if it is not open already, and returns it. */
const openMenu = () => {
  if (menuButton().getAttribute('aria-expanded') !== 'true') fireEvent.click(menuButton());
  return screen.getByRole('dialog', { name: 'Arrangement and arrows' });
};
const saved = async () => {
  await store.flush();
  return (await loadBoard(db, store.board()!.id))!;
};
const legendLabels = () => [...document.querySelectorAll('.board-legend .legend-label')].map((n) => n.textContent);

describe('Arrange menu', () => {
  it('opens and closes, by its button, by Escape and by a click outside', () => {
    const btn = menuButton();
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    openMenu();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Arrangement and arrows' })).toBeNull();
    // Escape closed the menu and did nothing else.
    expect(store.view()).toBe('levels');
    openMenu();
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    openMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Arrangement and arrows' })).toBeNull();
  });

  it('lets Escape through to the active tab while the board is hidden, and closes', () => {
    openMenu();
    // Ctrl/Cmd+1 hides the board's view with CSS; it stays mounted.
    const btn = menuButton();
    document.querySelector<HTMLElement>('.board-view')!.style.display = 'none';
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    fireEvent.keyDown(document, { key: 'Escape' });
    document.removeEventListener('keydown', reached);
    expect(reached).toHaveBeenCalledTimes(1);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it.each(['modal-overlay', 'spotlight-overlay'])('lets Escape through to a %s drawn over it, and closes', (over) => {
    openMenu();
    const front = document.body.appendChild(document.createElement('div'));
    if (over === 'spotlight-overlay') front.id = over;
    else front.className = over;
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    onTestFinished(() => {
      front.remove();
      document.removeEventListener('keydown', reached);
    });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(reached).toHaveBeenCalledTimes(1);
    expect(menuButton().getAttribute('aria-expanded')).toBe('false');
  });

  const layouts: { label: string; want: BoardLayout | undefined }[] = [
    { label: 'Layered →', want: 'layered-lr' },
    { label: 'Layered ↓', want: 'layered-tb' },
    { label: 'Grid', want: undefined },
  ];
  it.each(layouts)('layout $label is saved with the board', async ({ label, want }) => {
    if (!want) store.edit({ type: 'setLook', layout: 'layered-lr' });
    const menu = openMenu();
    const btn = within(within(menu).getByRole('group', { name: 'Layout' })).getByRole('button', { name: label });
    fireEvent.click(btn);
    expect(store.board()!.layout).toBe(want);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect((await saved()).layout).toBe(want);
  });

  const arrows: { label: string; want: EdgeStyle | undefined }[] = [
    { label: 'Bent', want: 'orthogonal' },
    { label: 'Curved', want: 'curved' },
    { label: 'Bus', want: 'bus' },
    { label: 'Straight', want: undefined },
  ];
  it.each(arrows)('arrows $label are saved with the board', async ({ label, want }) => {
    if (!want) store.edit({ type: 'setLook', edgeStyle: 'curved' });
    const menu = openMenu();
    fireEvent.click(within(within(menu).getByRole('group', { name: 'Arrows' })).getByRole('button', { name: label }));
    expect(store.board()!.edgeStyle).toBe(want);
    expect((await saved()).edgeStyle).toBe(want);
  });

  it('a choice is one undo step', () => {
    const menu = openMenu();
    fireEvent.click(within(within(menu).getByRole('group', { name: 'Layout' })).getByRole('button', { name: 'Layered ↓' }));
    store.undo();
    expect(store.board()!.layout).toBeUndefined();
  });

  it('Arrange this level lays the open level out, as one undo', () => {
    store.edit({ type: 'setLook', layout: 'layered-lr' });
    const top = () => store.board()!.elements.filter((e) => !e.parentId).map((e) => [e.id, e.x, e.y]);
    const before = top();
    fireEvent.click(within(openMenu()).getByRole('button', { name: 'Arrange this level' }));
    expect(top()).not.toEqual(before);
    // Layered left to right: the customer, who calls everything, comes first.
    const xs = Object.fromEntries(store.board()!.elements.filter((e) => !e.parentId).map((e) => [e.id, e.x!]));
    const customer = store.board()!.relations.find((r) => r.id === 'r-customer-dns')!.from;
    expect(Math.min(...Object.values(xs))).toBe(xs[customer]);
    store.undo();
    expect(top()).toEqual(before);
  });

  it("Arrange this level is for the levels view; bird's-eye has its own layout", () => {
    store.setView('birdseye');
    expect((within(openMenu()).getByRole('button', { name: 'Arrange this level' }) as HTMLButtonElement).disabled).toBe(true);
  });

  const autos: { name: string; view: 'levels' | 'birdseye'; changed: () => unknown }[] = [
    { name: 'the open level’s x/y in the levels view', view: 'levels', changed: () => store.board()!.elements.filter((e) => !e.parentId).map((e) => [e.id, e.x, e.y]) },
    { name: "every box's place in bird's-eye", view: 'birdseye', changed: () => store.board()!.elements.map((e) => [e.id, e.birdsEye]) },
  ];
  it.each(autos)('Auto arrange (ELK) lays out $name, as one undo', async ({ view, changed }) => {
    store.setView(view);
    const before = changed();
    fireEvent.click(within(openMenu()).getByRole('button', { name: 'Auto arrange' }));
    await waitFor(() => expect(changed()).not.toEqual(before));
    store.undo();
    expect(changed()).toEqual(before);
  });

  it('Auto arrange drops its layout when the board changed while ELK worked', async () => {
    const top = () => store.board()!.elements.filter((e) => !e.parentId).map((e) => [e.id, e.x, e.y]);
    const done = store.autoArrange();
    store.edit({ type: 'moveElement', id: 'shop', x: 5, y: 5 });
    const moved = top();
    await done;
    expect(top()).toEqual(moved);
    expect(store.notice()?.text).toMatch(/changed while it was being arranged/);
  });

  it('Reset dragged boxes is off until something was dragged', () => {
    const reset = () => within(openMenu()).getByRole('button', { name: 'Reset dragged boxes' }) as HTMLButtonElement;
    expect(reset().disabled).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    store.edit({ type: 'setBirdsEye', id: 'shop', at: { x: 10, y: 10 } });
    expect(reset().disabled).toBe(false);
  });
});

describe('colours and the legend', () => {
  it('a protocol-coloured board shows one legend row per family in use', () => {
    const used = new Set(store.board()!.relations.map((r) => r.protocol));
    const want = FAMILIES.filter((f) => f.protocols.some((p) => used.has(p))).map((f) => f.name);
    expect(legendLabels()).toEqual(want);
    const web = document.querySelector<HTMLElement>('.board-legend .legend-swatch')!;
    // jsdom normalises colours to rgb().
    expect(web.style.background).not.toBe('');
  });

  it('protocols no family knows share one Other row', () => {
    store.edit({ type: 'updateRelation', id: 'r-repo-rds', patch: { protocol: 'carrier-pigeon' } });
    store.edit({ type: 'updateRelation', id: 'r-repo-redis', patch: { protocol: 'smoke-signal' } });
    expect(legendLabels().filter((l) => l === 'Other')).toHaveLength(1);
    expect(document.querySelectorAll('.board-legend .legend-dot')).toHaveLength(2);
  });

  it('folds away and back', () => {
    const toggle = screen.getByRole('button', { name: /Arrow colours/ });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(legendLabels()).toEqual([]);
    fireEvent.click(toggle);
    expect(legendLabels().length).toBeGreaterThan(0);
  });

  it('turning colours off hides the legend; on brings it back; both saved', async () => {
    const box = () => within(openMenu()).getByRole('checkbox', { name: 'Colour arrows by protocol' }) as HTMLInputElement;
    expect(box().checked).toBe(true);
    fireEvent.click(box());
    expect(store.board()!.edgeColors).toBe('plain');
    expect(document.querySelector('.board-legend')).toBeNull();
    expect((await saved()).edgeColors).toBe('plain');
    fireEvent.click(box());
    expect(store.board()!.edgeColors).toBeUndefined();
    expect(legendLabels().length).toBeGreaterThan(0);
  });
});

describe("a connection's colour", () => {
  const select = () => {
    store.setSelection({ kind: 'relation', id: 'r-repo-rds' });
    return screen.getByLabelText('Arrow colour') as HTMLInputElement;
  };

  it('shows the protocol colour until it has its own', () => {
    expect(select().value).toBe(protocolColor('sql'));
    expect(screen.getByText('sql colour')).toBeTruthy();
  });

  it('picking a colour stores it on the relation, saved; the protocol button clears it', async () => {
    fireEvent.input(select(), { target: { value: '#ff00aa' } });
    expect(store.board()!.relations.find((r) => r.id === 'r-repo-rds')!.color).toBe('#ff00aa');
    expect((await saved()).relations.find((r) => r.id === 'r-repo-rds')!.color).toBe('#ff00aa');
    fireEvent.click(screen.getByRole('button', { name: "Use the protocol's" }));
    expect(store.board()!.relations.find((r) => r.id === 'r-repo-rds')!.color).toBeUndefined();
  });

  it('refuses a colour that is not #rgb or #rrggbb', () => {
    expect(store.edit({ type: 'updateRelation', id: 'r-repo-rds', patch: { color: 'red;background:url(x)' } })).toBe(false);
    expect(store.notice()?.kind).toBe('error');
    expect(store.board()!.relations.find((r) => r.id === 'r-repo-rds')!.color).toBeUndefined();
  });
});
