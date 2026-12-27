// Component versions from the diagram and the inspector, end to end under
// jsdom: real PGlite, store and simulator, the DOM-overlay renderer; only Go
// is faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardElement } from '../../types';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

let db: BoardDb;
let store: BoardStore;

//   shop (0,0)                          db (600,0)
//   └─ api (0,0)
//      └─ ctrl (0,0) ──────────────────▶ db
const at = (id: string, level: BoardElement['level'], x: number, parentId?: string): BoardElement =>
  ({ id, parentId, level, name: id.toUpperCase(), x, y: 0 });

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
  await store.create('Versions');
  for (const e of [at('shop', 'context', 0), at('db', 'context', 600), at('api', 'container', 0, 'shop'), at('ctrl', 'component', 0, 'api')]) {
    store.edit({ type: 'addElement', element: e });
  }
  store.edit({ type: 'addRelation', relation: { id: 'r', from: 'ctrl', to: 'db' } });
  store.edit({ type: 'addWorkflow', workflow: { id: 'w', name: 'Read', entry: 'ctrl', request: {} } });
  store.drill('shop');
  store.setMode('view');
  store.setSelection(null);
  await waitFor(() => expect(card('api')).not.toBeNull());
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
const badge = (id: string) => card(id)!.querySelector('.node-version')?.textContent ?? null;
const section = () => within(screen.getByRole('region', { name: 'Versions' }));
const nameField = () => section().getByLabelText<HTMLInputElement>('Version name');
const picker = () => section().getByLabelText<HTMLSelectElement>('Showing');
const press = (name: string) => fireEvent.click(section().getByRole('button', { name }));
const select = (id: string) => store.setSelection({ kind: 'element', id });
const element = (id: string) => store.board()!.elements.find((e) => e.id === id);
const inside = () => store.board()!.elements.filter((e) => e.parentId === 'api').map((e) => e.id);

/** A second version of api, without the controller. */
const revise = () => {
  select('api');
  press('+ New version');
  store.edit({ type: 'deleteElement', id: 'ctrl' });
};

describe('a component’s versions', () => {
  it('a box with only "version 1" has no badge, and nothing to pick or delete', () => {
    select('api');
    expect(badge('api')).toBeNull();
    expect(nameField().value).toBe('version 1');
    expect(section().queryByLabelText('Showing')).toBeNull();
    expect(section().queryByRole('button', { name: /^Delete/ })).toBeNull();
  });

  it('the right-click menu copies the one shown and opens it for revising', async () => {
    fireEvent.contextMenu(card('api')!, { button: 2, clientX: 40, clientY: 40 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'New version' }));
    expect(badge('api')).toBe('version 2');
    expect(card('api')!.getAttribute('aria-label')).toBe('API, version 2, has components inside');
    expect(store.mode()).toBe('edit');
    expect(store.selection()).toEqual({ kind: 'element', id: 'api' });
    expect(inside()).toEqual(['ctrl']);
    await store.flush();
    const saved = await loadBoard(db, store.board()!.id);
    expect(saved!.elements.find((e) => e.id === 'api')!.versions?.map((v) => v.name)).toEqual(['version 1', 'version 2']);
  });

  it('switching draws the other version, and the revision again', () => {
    revise();
    expect(inside()).toEqual([]);
    fireEvent.change(picker(), { target: { value: 'version 1' } });
    expect(inside()).toEqual(['ctrl']);
    expect(store.board()!.relations.map((r) => r.id)).toEqual(['r']);
    expect(picker().value).toBe('version 1');
    expect(badge('api')).toBe('version 1');
    fireEvent.change(picker(), { target: { value: 'version 2' } });
    expect(inside()).toEqual([]);
    expect(badge('api')).toBe('version 2');
  });

  it('looking inside the box stays inside it across a switch, named in the breadcrumbs', () => {
    // Something inside the controller, so it can be looked into.
    store.edit({ type: 'addElement', element: at('fn', 'code', 0, 'ctrl') });
    revise();
    fireEvent.change(picker(), { target: { value: 'version 1' } });
    store.drill('ctrl');
    expect(store.focus()).toBe('ctrl');
    select('api');
    // Version 2 has no controller: the view moves out to the box, not the top.
    fireEvent.change(picker(), { target: { value: 'version 2' } });
    expect(store.focus()).toBe('api');
    const crumbs = within(screen.getByRole('navigation', { name: 'Level' }));
    expect(crumbs.getByTitle('API').textContent).toBe('APIversion 2');
  });

  const names: { name: string; key: string }[] = [
    { name: 'Enter', key: 'Enter' },
    { name: 'leaving the field', key: '' },
  ];
  it.each(names)('a name is saved on $name', ({ key }) => {
    select('api');
    fireEvent.input(nameField(), { target: { value: ' with a queue ' } });
    if (key) fireEvent.keyDown(nameField(), { key });
    else fireEvent.change(nameField());
    expect(badge('api')).toBe('with a queue');
    expect(element('api')!.versionName).toBe('with a queue');
  });

  it('Escape keeps the old name', () => {
    select('api');
    fireEvent.input(nameField(), { target: { value: 'beta' } });
    fireEvent.keyDown(nameField(), { key: 'Escape' });
    expect(nameField().value).toBe('version 1');
    expect(element('api')!.versionName).toBeUndefined();
  });

  it('a name typed before another box is picked is still saved', async () => {
    select('api');
    fireEvent.input(nameField(), { target: { value: 'beta' } });
    select('db');
    await waitFor(() => expect(element('api')!.versionName).toBe('beta'));
    expect(element('db')!.versionName).toBeUndefined();
  });

  it('a name another version has is refused, and the field says the old one again', () => {
    revise();
    fireEvent.input(nameField(), { target: { value: 'version 1' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    expect(nameField().value).toBe('version 2');
    expect(screen.getByText('API already has a version called version 1')).toBeTruthy();
  });

  it('deleting a version asks first, and draws the one before', () => {
    revise();
    press('Delete version 2');
    expect(inside()).toEqual([]);
    press('Yes, delete');
    expect(inside()).toEqual(['ctrl']);
    expect(badge('api')).toBeNull();
    expect(element('api')!.versions).toBeUndefined();
  });

  it('a half-confirmed delete is dropped when another version is picked', () => {
    revise();
    press('Delete version 2');
    fireEvent.change(picker(), { target: { value: 'version 1' } });
    expect(section().queryByRole('button', { name: 'Yes, delete' })).toBeNull();
    expect(section().getByRole('button', { name: 'Delete version 1' })).toBeTruthy();
  });

  it('a replay re-runs against the version picked', async () => {
    select('api');
    press('+ New version');
    store.edit({ type: 'addElement', element: at('cache', 'component', 300, 'api') });
    await store.runWorkflow('w');
    const visited = () => new Set(store.trace()!.frames.map((f) => f.at));
    store.edit({ type: 'addRelation', relation: { id: 'r2', from: 'ctrl', to: 'cache' } });
    await waitFor(() => expect(visited().has('cache')).toBe(true));
    fireEvent.change(picker(), { target: { value: 'version 1' } });
    await waitFor(() => expect(visited().has('cache')).toBe(false));
    expect(store.activeWorkflow()).toBe('w');
  });

  it('past runs name the versions they went through', async () => {
    const listed = () => [...document.querySelectorAll('.dock-runs option')].slice(1).map((o) => o.textContent);
    await store.runWorkflow('w');
    await waitFor(() => expect(listed()).toHaveLength(1));
    expect(listed()[0]).not.toContain('API');
    select('api');
    press('+ New version');
    await store.runWorkflow('w');
    await waitFor(() => expect(listed()).toHaveLength(2));
    expect(listed()[0]).toContain('API: version 2');
    expect(listed()[1]).not.toContain('API');
  });

  it('a replay stops when the version picked has no such workflow', async () => {
    revise();
    fireEvent.change(picker(), { target: { value: 'version 1' } });
    await store.runWorkflow('w');
    fireEvent.change(picker(), { target: { value: 'version 2' } });
    expect(store.activeWorkflow()).toBeNull();
    expect(store.trace()).toBeNull();
  });

  it("a group in bird's-eye shows its version too", async () => {
    select('api');
    press('+ New version');
    store.setView('birdseye');
    await waitFor(() => expect(card('api')!.classList.contains('node-group')).toBe(true));
    expect(badge('api')).toBe('version 2');
  });
});
