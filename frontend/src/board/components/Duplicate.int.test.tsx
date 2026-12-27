// Duplicating a box: a copy of it and what is inside, beside it, ready to be
// named, and gone again with one undo.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { loadBoard } from '../db/repo';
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

const card = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-node-id]')].find((n) => n.querySelector('.node-name')?.textContent === name);
const at = (name: string) => {
  const slot = card(name)!.closest<HTMLElement>('.node-slot')!;
  return { x: parseFloat(slot.style.left), y: parseFloat(slot.style.top) };
};
const added = (name: string) => store.board()!.elements.find((e) => e.name === name)!;
const nameBox = () => document.querySelector<HTMLInputElement>('.inspector [data-element-name]')!;

describe('duplicating a box', () => {
  it('copies it with what is inside, in one step to undo, and names the copy', async () => {
    const before = store.board()!;
    store.setSelection({ kind: 'element', id: 'eks' });
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));

    const copy = added('EKS cluster (copy)');
    expect(copy.parentId).toBe('shop');
    expect(store.board()!.elements).toHaveLength(before.elements.length + 5);
    // The two arrows inside the cluster; those into and out of it stay behind.
    expect(store.board()!.relations).toHaveLength(before.relations.length + 2);
    expect(store.selection()).toEqual({ kind: 'element', id: copy.id });
    expect(store.mode()).toBe('edit');
    await waitFor(() => expect(document.activeElement).toBe(nameBox()));
    expect([nameBox().selectionStart, nameBox().selectionEnd]).toEqual([0, 'EKS cluster (copy)'.length]);

    // Stored as drawn.
    await store.flush();
    expect((await loadBoard(db, before.id))!.elements).toHaveLength(before.elements.length + 5);

    store.undo();
    expect(store.board()).toEqual(before);
    expect(store.selection()).toBeNull();
  });

  it('from a box’s menu, draws the copy beside it', async () => {
    store.drill('shop');
    await waitFor(() => expect(card('ElastiCache (Redis)')).toBeTruthy());
    fireEvent.contextMenu(card('ElastiCache (Redis)')!, { button: 2, clientX: 40, clientY: 40 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => expect(card('ElastiCache (Redis) (copy)')).toBeTruthy());
    const [from, to] = [at('ElastiCache (Redis)'), at('ElastiCache (Redis) (copy)')];
    expect(Math.abs(to.x - from.x) >= 200 || Math.abs(to.y - from.y) >= 96).toBe(true);
  });

  it('works in the bird’s-eye view, where the layout places the copy', async () => {
    store.setView('birdseye');
    store.setSelection({ kind: 'element', id: 'orders' });
    fireEvent.click(await screen.findByRole('button', { name: 'Duplicate' }));
    expect(added('Orders service (copy)').birdsEye).toBeUndefined();
    await waitFor(() => expect(card('Orders service (copy)')).toBeTruthy());
  });
});
