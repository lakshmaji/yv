// Projects, folders and the grid under jsdom: real PGlite, repo and store,
// only Go faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import { setAppMode } from '../../store';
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
  // As in the app: the board's dialogs answer only while it is showing.
  setAppMode('board');
  render(() => <BoardWorkspace store={store} active={() => true} />);
});
afterEach(async () => {
  cleanup();
  setAppMode('commands');
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const texts = (selector: string) => [...document.querySelectorAll(selector)].map((n) => n.textContent);
const heading = () => document.querySelector('.projects-head h2')?.textContent;
const cards = () => texts('.projects .card-name');
const trail = () => texts('.crumbs button');
const treeRows = () => texts('.board-list li .tree-name, .board-list li .board-item-name');
const card = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('.projects .card')].find((c) => c.querySelector('.card-name')?.textContent === name)!;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
// The tree names folders and boards too.
const tree = () => within(document.querySelector<HTMLElement>('.board-list')!);
const clickCard = (name: string, button: string) => fireEvent.click(within(card(name)).getByRole('button', { name: button }));
const crumb = (name: string) =>
  fireEvent.click([...document.querySelectorAll<HTMLElement>('.crumbs button')].find((b) => b.textContent === name)!);

/** Types a name into the form asking for `label` and submits it. */
function nameIt(label: string, name: string) {
  const input = screen.getByLabelText<HTMLInputElement>(label);
  fireEvent.input(input, { target: { value: name } });
  fireEvent.submit(input.closest('form')!);
}

async function createProject(name: string) {
  click('Create project');
  nameIt('Project name', name);
  await waitFor(() => expect(heading()).toBe(name));
}

async function openSampleHere() {
  fireEvent.click(screen.getByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()?.name).toBe('Shop on AWS'));
}

/** Payments, holding the checkout folder and the sample board; back at Payments. */
async function payments() {
  await createProject('Payments');
  click('+ New folder');
  nameIt('Folder name', 'checkout');
  await waitFor(() => expect(cards()).toContain('checkout'));
  await openSampleHere();
  crumb('Payments');
  await waitFor(() => expect(cards()).toEqual(['checkout', 'Shop on AWS']));
}

describe('home', () => {
  it('with nothing yet: the welcome, Create project and the samples', async () => {
    expect(await screen.findByRole('button', { name: 'Create project' })).toBeTruthy();
    expect(screen.getByText('Open the AWS sample')).toBeTruthy();
    expect(screen.getByText('Open the chat app sample')).toBeTruthy();
    expect(cards()).toEqual([]);
    expect(treeRows()).toEqual([]);
    // Components belong to a project.
    expect(document.querySelector('.palette')).toBeNull();
  });

  it('Create project opens it, with a blank board and the samples to start from', async () => {
    await createProject('Payments');
    expect(trail()).toEqual(['Projects', 'Payments']);
    expect(screen.getByText('Blank board')).toBeTruthy();
    expect(screen.getByText('Open the AWS sample')).toBeTruthy();
    expect(treeRows()).toEqual(['Payments']);
    // Components wait for a diagram.
    expect(document.querySelector('.palette')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide the project list' })).toBeNull();
  });

  it('an open diagram has components in place of the project list', async () => {
    await openSampleHere();
    expect(document.querySelector('.palette')).not.toBeNull();
    expect(document.querySelector('.board-list')).toBeNull();
    crumb('AWS shop');
    await waitFor(() => expect(document.querySelector('.board-list')).not.toBeNull());
    expect(document.querySelector('.palette')).toBeNull();
  });

  it('a sample opened at home goes in a project named for it', async () => {
    await openSampleHere();
    expect(trail()).toEqual(['Projects', 'AWS shop', 'Shop on AWS']);
    crumb('Projects');
    await waitFor(() => expect(cards()).toEqual(['AWS shop']));
    expect(card('AWS shop').querySelector('.card-meta')?.textContent).toBe('1 board');
  });

  it('Escape drops the name form without making anything', async () => {
    click('Create project');
    fireEvent.keyDown(screen.getByLabelText('Project name'), { key: 'Escape' });
    expect(screen.queryByLabelText('Project name')).toBeNull();
    expect(store.folders()).toEqual([]);
  });
});

describe('inside a project', () => {
  it('shows its folders and boards, with a picture of each board', async () => {
    await payments();
    expect(treeRows()).toEqual(['Payments', 'checkout', 'Shop on AWS']);
    await waitFor(() => expect(card('Shop on AWS').querySelectorAll('.thumb rect')).toHaveLength(4));
    expect(card('checkout').querySelector('.card-meta')?.textContent).toBe('Empty');
    // With boards in it, the samples shrink to a line.
    expect(screen.queryByText('Open the AWS sample')).toBeNull();
    click('+ Chat sample');
    await waitFor(() => expect(trail()).toEqual(['Projects', 'Payments', 'Chat app']));
  });

  it('a sub-folder is entered from its card and left by the crumbs', async () => {
    await payments();
    click('Open checkout');
    await waitFor(() => expect(heading()).toBe('checkout'));
    expect(trail()).toEqual(['Projects', 'Payments', 'checkout']);
    expect(screen.getByText('Blank board')).toBeTruthy();
    crumb('Payments');
    await waitFor(() => expect(cards()).toEqual(['checkout', 'Shop on AWS']));
  });

  it('the tree opens folders and boards, and folds a folder away', async () => {
    await payments();
    click('Collapse Payments');
    expect(treeRows()).toEqual(['Payments']);
    click('Expand Payments');
    fireEvent.click(tree().getByRole('button', { name: 'checkout' }));
    await waitFor(() => expect(heading()).toBe('checkout'));
    fireEvent.click(document.querySelector<HTMLElement>('.board-item')!);
    await waitFor(() => expect(trail()).toEqual(['Projects', 'Payments', 'Shop on AWS']));
  });

  // Its ✕ used to turn into a Delete button that stayed armed until another
  // row's was pressed.
  it('the tree asks before deleting a board, and Escape only closes the question', async () => {
    await createProject('Payments');
    await openSampleHere();
    crumb('Payments');
    await waitFor(() => expect(store.board()).toBeNull());
    const remove = () => fireEvent.click(tree().getByRole('button', { name: 'Delete Shop on AWS' }));

    remove();
    const keep = within(screen.getByRole('dialog')).getByRole('button', { name: 'Keep it' });
    await waitFor(() => expect(document.activeElement).toBe(keep));
    fireEvent.keyDown(keep, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.boards()).toHaveLength(1);

    remove();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(store.boards()).toEqual([]));
  });

  it("a board's size is right on its card after it is edited", async () => {
    await createProject('Payments');
    await openSampleHere();
    store.place('generic.redis');
    crumb('Payments');
    await waitFor(() => expect(card('Shop on AWS')?.querySelector('.card-meta')?.textContent).toBe('20 elements'));
  });

  // Opening a board takes the list away, so a rename begun by a double-click
  // went with it. The pencil is the way to rename from the list.
  it('a double-click in the tree starts no rename, and the handle names the list', async () => {
    await payments();
    expect(screen.getByRole('separator', { name: 'Resize the project list' })).toBeTruthy();
    fireEvent.dblClick(tree().getByRole('button', { name: /^Shop on AWS/ }));
    expect(screen.queryByLabelText('New board name')).toBeNull();
  });

  it('the tree makes an empty board in the current folder', async () => {
    await createProject('Payments');
    click('New board');
    nameIt('Board name', 'Retries');
    await waitFor(() => expect(trail()).toEqual(['Projects', 'Payments', 'Retries']));
    expect(store.board()?.elements).toEqual([]);
  });
});

describe('card actions', () => {
  const renames: { name: string; card: string; field: string; to: string }[] = [
    { name: 'a folder', card: 'checkout', field: 'New folder name', to: 'refunds' },
    { name: 'a board', card: 'Shop on AWS', field: 'New board name', to: 'Checkout flow' },
  ];
  it.each(renames)('renames $name in place', async ({ card: from, field, to }) => {
    await payments();
    clickCard(from, `Rename ${from}`);
    const input = screen.getByLabelText<HTMLInputElement>(field);
    fireEvent.input(input, { target: { value: to } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(cards()).toContain(to));
    expect(cards()).not.toContain(from);
    expect(treeRows()).toContain(to);
  });

  // A copy is how a new version of an architecture starts, so it is named there
  // and then rather than left as "(copy)".
  const copies: { name: string; card: string; field: string; copy: string; want: string[] }[] = [
    { name: 'a board', card: 'Shop on AWS', field: 'New board name', copy: 'Shop on AWS (copy)', want: ['checkout', 'Shop on AWS', 'v2'] },
    { name: 'a folder', card: 'checkout', field: 'New folder name', copy: 'checkout (copy)', want: ['checkout', 'Shop on AWS', 'v2'] },
  ];
  it.each(copies)('duplicates $name and asks what to call the copy', async ({ card: from, field, copy, want }) => {
    await payments();
    clickCard(from, `Duplicate ${from}`);
    const input = await screen.findByLabelText<HTMLInputElement>(field);
    expect(input.value).toBe(copy);
    await waitFor(() => expect(document.activeElement).toBe(input));
    fireEvent.input(input, { target: { value: 'v2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect([...cards()].sort()).toEqual([...want].sort()));
  });

  // A longer name could not be exported.
  it('every box that names a project, folder or board stops at what a board file holds', async () => {
    const limit = (label: string) => screen.getByLabelText<HTMLInputElement>(label).maxLength;
    const drop = (label: string) => fireEvent.keyDown(screen.getByLabelText(label), { key: 'Escape' });
    click('Create project');
    expect(limit('Project name')).toBe(512);
    drop('Project name');
    await payments();
    click('New board');
    expect(limit('Board name')).toBe(512);
    drop('Board name');
    clickCard('checkout', 'Rename checkout');
    expect(limit('New folder name')).toBe(512);
    drop('New folder name');
    clickCard('Shop on AWS', 'Rename Shop on AWS');
    expect(limit('New board name')).toBe(512);
    drop('New board name');
    fireEvent.click(tree().getByRole('button', { name: 'Rename Shop on AWS' }));
    expect(limit('New board name')).toBe(512);
  });

  it('moves a board into another folder', async () => {
    await payments();
    clickCard('Shop on AWS', 'Move Shop on AWS');
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Payments › checkout' }));
    await waitFor(() => expect(cards()).toEqual(['checkout']));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(card('checkout').querySelector('.card-meta')?.textContent).toBe('1 board');
  });

  // A whole architecture's next version: a copy of its project, kept inside it.
  it('keeps a duplicated project as a folder of the original, and lets it out again', async () => {
    await payments();
    crumb('Projects');
    await waitFor(() => expect(cards()).toEqual(['Payments']));
    clickCard('Payments', 'Duplicate Payments');
    const input = await screen.findByLabelText<HTMLInputElement>('New folder name');
    fireEvent.input(input, { target: { value: 'v2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(cards()).toEqual(['Payments', 'v2']));

    clickCard('v2', 'Move v2');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Payments' }));
    await waitFor(() => expect(cards()).toEqual(['Payments']));
    fireEvent.click(within(card('Payments')).getByRole('button', { name: 'Open Payments' }));
    await waitFor(() => expect(cards()).toEqual(['checkout', 'v2', 'Shop on AWS']));

    clickCard('v2', 'Move v2');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Projects (as its own project)' }));
    await waitFor(() => expect(cards()).toEqual(['checkout', 'Shop on AWS']));
    crumb('Projects');
    await waitFor(() => expect(cards()).toEqual(['Payments', 'v2']));
  });

  const deletes: { name: string; card: string; says: string; left: string[] }[] = [
    { name: 'a board', card: 'Shop on AWS', says: 'Its boxes, connections, workflows and replay runs go with it.', left: ['checkout'] },
    { name: 'an empty folder', card: 'checkout', says: 'It is empty.', left: ['Shop on AWS'] },
  ];
  it.each(deletes)('deletes $name once confirmed', async ({ card: name, says, left }) => {
    await payments();
    clickCard(name, `Delete ${name}`);
    expect(screen.getByRole('dialog').textContent).toContain(says);
    click('Keep it');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cards()).toContain(name);
    clickCard(name, `Delete ${name}`);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(cards()).toEqual(left));
  });

  it('deleting a project says what goes with it, then leaves the welcome', async () => {
    await payments();
    crumb('Projects');
    await waitFor(() => expect(cards()).toEqual(['Payments']));
    clickCard('Payments', 'Delete Payments');
    expect(screen.getByRole('dialog').textContent).toContain('It holds 1 folder and 1 board, and they go with it.');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create project' })).toBeTruthy());
    await waitFor(() => expect(store.boards()).toEqual([]));
  });
});
