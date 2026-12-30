// The inspector's fields under jsdom: the box sizes they ask for. Layout itself
// is asserted in board.css.test.ts and was checked in WebKit.
import { pick } from '../../test/select';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import type { EditOp } from '../model/edits';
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
    // With one the palette offers "+ New component".
    components: {
      ListBoardComponents: async () => [],
      SaveBoardComponent: async () => '',
      DeleteBoardComponent: async () => '',
      PickBoardComponentIcon: async () => ({}),
    },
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

// Armed on one thing, the button stayed armed for the next selected, whose
// confirm it then was.
describe('a delete armed on one thing', () => {
  const cases: { kind: 'element' | 'relation' | 'workflow'; first: string; then: string; label: string }[] = [
    { kind: 'element', first: 'customer', then: 'email', label: 'Delete' },
    { kind: 'relation', first: 'r-customer-dns', then: 'r-dns-cdn', label: 'Delete connection' },
    { kind: 'workflow', first: 'checkout', then: 'blocked', label: 'Delete workflow' },
  ];
  it.each(cases)('does not follow to another $kind', async ({ kind, first, then, label }) => {
    store.setSelection({ kind, id: first });
    fireEvent.click(await screen.findByRole('button', { name: label }));
    expect(screen.getByRole('button', { name: 'Yes, delete' })).toBeTruthy();
    store.setSelection({ kind, id: then });
    expect(screen.queryByRole('button', { name: 'Yes, delete' })).toBeNull();
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
  });
});

// The board file holds no such transform: export refused the whole board.
describe('a transform with no ops and no script', () => {
  it('says so until it has one', async () => {
    store.setSelection({ kind: 'element', id: 'customer' });
    const inspector = document.querySelector('.inspector') as HTMLElement;
    const hint = () => inspector.querySelector('.transform-empty');
    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add' }));
    expect(hint()).toBeNull();
    fireEvent.click(within(inspector).getByTitle('Remove op'));
    expect(hint()?.textContent).toBe('Add an op or a script: a board file cannot hold an empty transform.');
    fireEvent.input(inspector.querySelector('.transform textarea')!, { target: { value: 'return packet;' } });
    expect(hint()).toBeNull();
  });
});

// A connection honours only what happens to a packet on its way, so these did
// nothing there, without a word.
describe('the ops on offer', () => {
  it.each<{ kind: 'element' | 'relation'; id: string; off: string[] }>([
    { kind: 'element', id: 'customer', off: [] },
    { kind: 'relation', id: 'r-customer-dns', off: ['route', 'fanOut', 'enqueue', 'respond'] },
  ])('on a selected $kind leave out $off', async ({ kind, id, off }) => {
    store.setSelection({ kind, id });
    const inspector = await waitFor(() => document.querySelector('.inspector') as HTMLElement);
    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add' }));
    fireEvent.click(inspector.querySelector('.op [role="combobox"]')!);
    const disabled = [...inspector.querySelectorAll<HTMLElement>('[role="option"][aria-disabled="true"]')];
    expect(disabled.map((o) => o.dataset.value)).toEqual(off);
  });
});

describe('a JSON field', () => {
  const object = (keys: number) => Object.fromEntries(Array.from({ length: keys }, (_, i) => [`k${i}`, i]));
  const cases: { name: string; props: Record<string, unknown> | undefined; rows: number }[] = [
    { name: 'an empty one asks for its own minimum', props: undefined, rows: 2 },
    { name: 'a short object is shown whole', props: object(3), rows: 5 },
    { name: 'a long one stops growing and scrolls', props: object(40), rows: 12 },
  ];
  it.each(cases)('$name', async ({ props, rows }) => {
    store.edit({ type: 'updateElement', id: 'customer', patch: { props } });
    store.setSelection({ kind: 'element', id: 'customer' });
    await waitFor(() => expect(document.querySelector('.inspector .json-field')).not.toBeNull());
    expect(document.querySelector<HTMLTextAreaElement>('.inspector .json-field')!.rows).toBe(rows);
  });
});

describe('the seed field', () => {
  const field = () => document.querySelector<HTMLInputElement>('.inspector input[type="number"]')!;
  const seed = () => store.board()!.workflows!.find((w) => w.id === 'checkout')!.seed;
  // Typed one value at a time, as the browser reports it: a number half typed
  // reads as ''.
  const cases: { name: string; typed: string[]; seed: number; shown: string }[] = [
    { name: 'a whole number is taken', typed: ['7'], seed: 7, shown: '7' },
    { name: 'a negative one too, typed from its sign', typed: ['', '-3'], seed: -3, shown: '-3' },
    { name: 'an emptied field leaves the seed alone', typed: [''], seed: 5, shown: '5' },
    { name: 'a fraction is refused', typed: ['1', '', '1.5'], seed: 1, shown: '1' },
    { name: 'zero is one, as in a board file', typed: ['0'], seed: 1, shown: '1' },
  ];
  it.each(cases)('$name', async ({ typed, seed: want, shown }) => {
    store.setSelection({ kind: 'workflow', id: 'checkout' });
    await waitFor(() => expect(field()).not.toBeNull());
    for (const value of typed) fireEvent.input(field(), { target: { value } });
    fireEvent.blur(field());
    expect(seed()).toBe(want);
    expect(field().value).toBe(shown);
  });
});

describe("the component editor's latency", () => {
  it('keeps a fraction as typed', async () => {
    fireEvent.click(screen.getByText('+ New component'));
    const latency = await screen.findByLabelText<HTMLInputElement>('Latency (ms)');
    fireEvent.input(latency, { target: { value: '0.50' } });
    expect(latency.value).toBe('0.50');
  });
});

// A press on the canvas can change the selection while a JSON box still has
// the focus, and WebKit fires no blur for a box that is taken away. jsdom fires
// none either, so changing the selection here does what the press does.
describe('a JSON box', () => {
  const box = (name: string) => screen.getByRole<HTMLTextAreaElement>('textbox', { name });
  const type = async (name: string, text: string) => {
    await waitFor(() => box(name));
    box(name).focus();
    fireEvent.input(box(name), { target: { value: text } });
  };
  // Where focus goes once the press is through.
  const leave = () => (document.activeElement as HTMLElement).blur();
  const props = () => store.board()!.elements.find((e) => e.id === 'customer')!.props;
  const args = (id: string) => store.board()!.relations.find((r) => r.id === id)!.transforms![0].ops![0].args;

  it('taken away while focused saves what was typed', async () => {
    store.setSelection({ kind: 'element', id: 'customer' });
    await type('Properties (JSON)', '{"tier":1}');
    store.setSelection(null);
    leave();
    await waitFor(() => expect(props()).toEqual({ tier: 1 }));
  });

  it("never writes one arrow's transform into another's", async () => {
    for (const id of ['r-customer-dns', 'r-dns-cdn']) {
      store.edit({ type: 'setTransforms', scope: { kind: 'relation', id }, transforms: [{ id: `t-${id}`, ops: [{ op: 'log', args: { message: id } }] }] });
    }
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    await type('args', '{"message":"typed"}');
    store.setSelection({ kind: 'relation', id: 'r-dns-cdn' });
    leave();
    await waitFor(() => expect(args('r-customer-dns')).toEqual({ message: 'typed' }));
    expect(args('r-dns-cdn')).toEqual({ message: 'r-dns-cdn' });
    expect(box('args').value).toContain('r-dns-cdn');
  });

  it('left untouched is not an edit', async () => {
    store.setSelection({ kind: 'element', id: 'customer' });
    await waitFor(() => box('Properties (JSON)'));
    const steps = store.history()!.past.length;
    box('Properties (JSON)').focus();
    leave();
    expect(store.history()!.past.length).toBe(steps);
  });

  // What would not parse is only in the box: an edit beside it must not
  // bring the stored value back over it. Found by class, as the error is
  // inside the label and changes its name.
  const draft = () => document.querySelector<HTMLTextAreaElement>('.json-field')!;
  const complaints = () => document.querySelectorAll('.field-error').length;

  const edits: { name: string; op: EditOp; shown: string; errors: number }[] = [
    { name: 'a rename', op: { type: 'updateElement', id: 'customer', patch: { name: 'Shopper' } }, shown: '{"tier": ', errors: 1 },
    { name: 'a move', op: { type: 'moveElement', id: 'customer', x: 1, y: 2 }, shown: '{"tier": ', errors: 1 },
    { name: 'a new value from elsewhere', op: { type: 'updateElement', id: 'customer', patch: { props: { tier: 2 } } }, shown: '{\n  "tier": 2\n}', errors: 0 },
  ];
  it.each(edits)('with an unfinished draft, $name shows the right text', async ({ op, shown, errors }) => {
    store.setSelection({ kind: 'element', id: 'customer' });
    await type('Properties (JSON)', '{"tier": ');
    leave();
    expect(complaints()).toBe(1);
    store.edit(op);
    expect(draft().value).toBe(shown);
    expect(complaints()).toBe(errors);
  });

  // Two ops of one kind start with the same example arguments.
  it('a removed op takes its unfinished args with it', async () => {
    store.setSelection({ kind: 'element', id: 'customer' });
    const inspector = await waitFor(() => document.querySelector('.inspector') as HTMLElement);
    fireEvent.click(within(inspector).getByRole('button', { name: '+ Add' }));
    for (let i = 0; i < 2; i++) fireEvent.click(within(inspector).getByRole('button', { name: '+ op' }));
    // The transform's ops are setHeader, log, log; the box of the first log.
    const logArgs = () => inspector.querySelectorAll<HTMLTextAreaElement>('.transform .json-field')[1];
    logArgs().focus();
    fireEvent.input(logArgs(), { target: { value: '{"message": ' } });
    leave();
    expect(complaints()).toBe(1);
    fireEvent.click(within(inspector).getAllByTitle('Remove op')[1]);
    expect(logArgs().value).toBe('{\n  "message": "hello"\n}');
    expect(complaints()).toBe(0);
  });
});

describe('a press on the canvas', () => {
  it('leaves the field, so the board has the keys again', async () => {
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    const label = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Label' });
    label.focus();
    expect(document.activeElement).toBe(label);
    fireEvent.pointerDown(document.querySelector('.board-canvas')!, { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(window, { clientX: 5, clientY: 5 });
    expect(document.activeElement).not.toBe(label);
  });
});

// What a board file may hold (internal/board/validate.go): past it, the board
// was kept here and then refused at export.
describe('a field holds what a board file can', () => {
  const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
  const protocol = () => store.board()!.relations.find((r) => r.id === 'r-customer-dns')!.protocol;

  it.each([
    { typed: 'HTTP/2', want: 'http2' },
    { typed: 'web socket', want: 'websocket' },
    // Nothing the file takes was added, so the field has to be put back.
    { typed: 'https/', want: 'https' },
  ])('takes the protocol $typed as $want', async ({ typed, want }) => {
    store.setSelection({ kind: 'relation', id: 'r-customer-dns' });
    await waitFor(() => field('Protocol'));
    fireEvent.input(field('Protocol'), { target: { value: typed } });
    fireEvent.change(field('Protocol'));
    expect(protocol()).toBe(want);
    expect(field('Protocol').value).toBe(want);
  });

  it.each([
    { what: "a box's name", kind: 'element' as const, id: 'customer', name: 'Name', max: 512 },
    { what: "a box's technology", kind: 'element' as const, id: 'customer', name: 'Technology', max: 512 },
    { what: "a box's description", kind: 'element' as const, id: 'customer', name: 'Description', max: 2048 },
    { what: "a version's name", kind: 'element' as const, id: 'customer', name: 'Version name', max: 512 },
    { what: "an arrow's protocol", kind: 'relation' as const, id: 'r-customer-dns', name: 'Protocol', max: 16 },
    { what: "an arrow's label", kind: 'relation' as const, id: 'r-customer-dns', name: 'Label', max: 512 },
    { what: "a workflow's name", kind: 'workflow' as const, id: 'checkout', name: 'Name', max: 512 },
  ])('$what stops at $max', async ({ kind, id, name, max }) => {
    store.setSelection({ kind, id });
    await waitFor(() => field(name));
    expect(field(name).maxLength).toBe(max);
  });

  it("the board's name stops at 512, and a transform's fields at theirs", async () => {
    store.setSelection(null);
    await waitFor(() => field('Board name'));
    expect(field('Board name').maxLength).toBe(512);
    fireEvent.click(screen.getByText('+ Add'));
    const transform = () => document.querySelector('.inspector .transform')!;
    await waitFor(() => expect(transform()).not.toBeNull());
    expect(transform().querySelector<HTMLInputElement>('.transform-name')!.maxLength).toBe(512);
    expect(transform().querySelector<HTMLInputElement>('input.mono')!.maxLength).toBe(512);
    expect(transform().querySelector<HTMLTextAreaElement>('textarea.mono')!.maxLength).toBe(16384);
  });

  it('a place stops at 32 transforms, and a transform at 32 ops', async () => {
    const ops = Array.from({ length: 32 }, () => ({ op: 'skip' as const }));
    const transforms = Array.from({ length: 32 }, (_, i) => ({ id: `t${i}`, ops }));
    store.edit({ type: 'setTransforms', scope: { kind: 'element', id: 'customer' }, transforms });
    store.setSelection({ kind: 'element', id: 'customer' });
    const inspector = await waitFor(() => document.querySelector('.inspector') as HTMLElement);
    await waitFor(() => expect(inspector.querySelectorAll('.transform')).toHaveLength(32));
    expect(within(inspector).getByRole<HTMLButtonElement>('button', { name: '+ Add' }).disabled).toBe(true);
    expect(within(inspector).getAllByRole<HTMLButtonElement>('button', { name: '+ op' })[0].disabled).toBe(true);
  });
});

// An empty name is refused, so clearing a field to retype it raised a notice
// that was still there after the new name had been taken.
describe('a name being retyped', () => {
  const cases: { what: string; label: string; select: () => void; stored: () => string; was: string }[] = [
    {
      what: 'box', label: 'Name', was: 'Customer',
      select: () => store.setSelection({ kind: 'element', id: 'customer' }),
      stored: () => store.board()!.elements.find((e) => e.id === 'customer')!.name,
    },
    {
      what: 'workflow', label: 'Name', was: 'Checkout',
      select: () => store.setSelection({ kind: 'workflow', id: 'checkout' }),
      stored: () => store.board()!.workflows!.find((w) => w.id === 'checkout')!.name,
    },
    { what: 'board', label: 'Board name', was: 'Shop on AWS', select: () => store.setSelection(null), stored: () => store.board()!.name },
  ];
  it.each(cases)('of a $what is not refused while the field is empty', ({ label, select, stored, was }) => {
    select();
    const box = () => within(document.querySelector('.inspector') as HTMLElement).getByLabelText<HTMLInputElement>(label);
    fireEvent.input(box(), { target: { value: '' } });
    expect([box().value, stored(), store.notice()]).toEqual(['', was, null]);
    // Left empty, it says the name it still has.
    fireEvent.blur(box());
    expect(box().value).toBe(was);
    fireEvent.input(box(), { target: { value: '  ' } });
    fireEvent.input(box(), { target: { value: 'Pay' } });
    expect([stored(), store.notice()]).toEqual(['Pay', null]);
  });
});

// The board keeps its level; the list went on showing the one it refused.
describe('a level the board refuses', () => {
  it('leaves the list on the level the box has', () => {
    store.setSelection({ kind: 'element', id: 'shop' });
    const list = () => within(document.querySelector('.inspector') as HTMLElement).getByLabelText<HTMLButtonElement>('C4 level');
    // Shop Platform holds containers, which cannot sit inside a component.
    pick(list(), 'component');
    expect([list().value, store.notice()?.kind]).toEqual(['context', 'error']);
  });
});

// The emptied field sent no description at all, so the board kept the old one.
describe('the board description', () => {
  it('can be emptied', () => {
    store.setSelection(null);
    const box = () => within(document.querySelector('.inspector') as HTMLElement).getByLabelText<HTMLTextAreaElement>('Description');
    fireEvent.input(box(), { target: { value: 'Takes the orders.' } });
    expect(store.board()!.description).toBe('Takes the orders.');
    fireEvent.input(box(), { target: { value: '' } });
    expect([store.board()!.description, store.board()!.name]).toEqual([undefined, 'Shop on AWS']);
    // A rename alone leaves it as it is.
    fireEvent.input(box(), { target: { value: 'Ships them.' } });
    store.edit({ type: 'renameBoard', name: 'Shop' });
    expect([store.board()!.description, store.board()!.name]).toEqual(['Ships them.', 'Shop']);
  });
});
