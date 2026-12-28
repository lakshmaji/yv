// Resizing the board's panels by their handles, under jsdom. It lays nothing
// out, so a drag starts from the stored size; WebKit measures the drawn one.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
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

const handle = (name: string) => screen.getByRole('separator', { name });
const sizeVar = (name: string) => document.querySelector<HTMLElement>('.board-view')!.style.getPropertyValue(name);

const cases: { name: string; handle: string; to: { clientX: number; clientY: number }; property: string; initial: string; want: string }[] = [
  { name: 'the left panel', handle: 'Resize the boards and components', to: { clientX: 150, clientY: 100 }, property: '--board-left-size', initial: '220px', want: '270px' },
  { name: 'the inspector', handle: 'Resize the inspector', to: { clientX: 50, clientY: 100 }, property: '--board-right-size', initial: '300px', want: '350px' },
  { name: 'the replay log', handle: 'Resize the replay log', to: { clientX: 100, clientY: 60 }, property: '--board-dock-size', initial: '200px', want: '240px' },
];

describe('dragging a panel handle', () => {
  it.each(cases)('resizes $name until the button is let go', async ({ handle: name, to, property, initial, want }) => {
    // The replay log, and so its handle, is there once a workflow has run.
    await store.runWorkflow(store.board()!.workflows![0].id);
    expect(sizeVar(property)).toBe(initial);
    // The press is prevented: unprevented, WebKit would select text and cancel the pointer.
    expect(fireEvent.pointerDown(handle(name), { button: 0, clientX: 100, clientY: 100 })).toBe(false);
    fireEvent.pointerMove(window, to);
    expect(sizeVar(property)).toBe(want);
    fireEvent.pointerUp(window, to);
    fireEvent.pointerMove(window, { clientX: 100, clientY: 100 });
    expect(sizeVar(property)).toBe(want);
    fireEvent.dblClick(handle(name));
    expect(sizeVar(property)).toBe(initial);
  });

  it('ignores a right-button press', () => {
    expect(fireEvent.pointerDown(handle('Resize the inspector'), { button: 2, clientX: 100 })).toBe(true);
    fireEvent.pointerMove(window, { clientX: 0 });
    expect(sizeVar('--board-right-size')).toBe('300px');
  });
});

describe('a focused handle', () => {
  it('takes the arrow keys without stepping the replay', async () => {
    await store.runWorkflow(store.board()!.workflows![0].id);
    await waitFor(() => expect(store.trace()).not.toBeNull());
    expect(store.timeline().cursor).toBe(0);
    fireEvent.keyDown(handle('Resize the boards and components'), { key: 'ArrowRight' });
    expect(sizeVar('--board-left-size')).toBe('236px');
    expect(store.timeline().cursor).toBe(0);
  });
});

describe('the replay log before a run', () => {
  it('has no handle: there is nothing to resize', () => {
    expect(screen.queryByRole('separator', { name: 'Resize the replay log' })).toBeNull();
  });
});

describe('a folded panel', () => {
  it('has no handle', async () => {
    await store.runWorkflow(store.board()!.workflows![0].id);
    expect(screen.queryAllByRole('separator')).toHaveLength(3);
    fireEvent.click(screen.getByLabelText('Hide the boards and components'));
    fireEvent.click(screen.getByLabelText('Hide the inspector'));
    fireEvent.click(screen.getByLabelText('Hide the replay panel'));
    expect(screen.queryAllByRole('separator')).toHaveLength(0);
  });
});
