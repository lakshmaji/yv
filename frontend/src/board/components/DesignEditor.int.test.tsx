// The design editor and panel end to end under jsdom: real PGlite, the real
// store and repo, real pointer events; only Go is faked.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type { CustomComponent } from '../../types';
import { setCustomComponents, setDesignIcons } from '../catalog/custom';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { listDesigns } from '../db/repo';
import type { DesignStroke, DesignText } from '../design/doc';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore, type ComponentBridge } from '../store';
import BoardWorkspace from './BoardWorkspace';
import { appKeydown } from '../../lib/appKeys';
import { setAppMode } from '../../store';

// appKeys reaches wails.ts, which reads window.go as it loads.
vi.hoisted(() => {
  (window as unknown as { go: unknown }).go = { main: { App: {} } };
  (window as unknown as { runtime: unknown }).runtime = {};
});

let db: BoardDb;
let store: BoardStore;
let components: CustomComponent[];

const bridge: ComponentBridge = {
  async ListBoardComponents() { return components; },
  async SaveBoardComponent(c) { components = [...components.filter((x) => x.id !== c.id), c]; return ''; },
  async DeleteBoardComponent(id) { components = components.filter((x) => x.id !== id); return ''; },
  async PickBoardComponentIcon() { return {}; },
};

beforeEach(async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // jsdom lays nothing out: make the drawing canvas 128px square at the origin,
  // so a pointer at (x, y) is design point (x, y).
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const size = this.classList?.contains('de-canvas') ? 128 : 0;
    return { left: 0, top: 0, right: size, bottom: size, width: size, height: size, x: 0, y: 0, toJSON() {} } as DOMRect;
  });
  components = [];
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    components: bridge,
    saveDelayMs: 60_000,
  });
  await store.refresh();
  // As in the app: the editors take keys only while the board is showing.
  setAppMode('board');
  render(() => <BoardWorkspace store={store} active={() => true} />);
  fireEvent.click(await screen.findByText('Open the AWS sample'));
  await waitFor(() => expect(store.board()).not.toBeNull());
});
afterEach(async () => {
  cleanup();
  setAppMode('commands');
  vi.restoreAllMocks();
  store.dispose();
  setCustomComponents([]);
  setDesignIcons(new Map());
  await db.close();
});

const canvas = () => document.querySelector<SVGSVGElement>('.de-canvas')!;
const editor = () => document.querySelector<HTMLElement>('.design-editor');
const items = () => [...canvas().querySelectorAll('[data-item]')].map((n) => n.nodeName);
const tool = (name: RegExp) => fireEvent.click(within(screen.getByRole('group', { name: 'Tool' })).getByRole('button', { name }));
const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) =>
  fireEvent[type](canvas(), { clientX: x, clientY: y, button: 0, pointerId: 1 });
function stroke(...pts: [number, number][]) {
  pointer('pointerDown', ...pts[0]);
  for (const p of pts.slice(1)) pointer('pointerMove', ...p);
  pointer('pointerUp', ...pts[pts.length - 1]);
}
const openNew = () => fireEvent.click(screen.getByRole('button', { name: '+ New design' }));
async function saveAs(name: string) {
  fireEvent.input(screen.getByLabelText('Design name'), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Save design' }));
  await waitFor(() => expect(editor()).toBeNull());
}

describe('drawing', () => {
  it('a pen stroke is saved to the database and shown in the panel', async () => {
    openNew();
    stroke([10, 10], [20, 12], [30, 30], [64, 64]);
    expect(items()).toEqual(['path']);
    await saveAs('Logo');

    const [d] = await listDesigns(db);
    expect(d.name).toBe('Logo');
    const s = d.doc.items[0] as DesignStroke;
    expect(s).toMatchObject({ kind: 'stroke', color: '#58a6ff', width: 6 });
    expect(s.points.slice(0, 2)).toEqual([10, 10]);
    expect(s.points.slice(-2)).toEqual([64, 64]);
    const tile = screen.getByRole('button', { name: 'Logo' });
    expect(tile.querySelector('img')!.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
  });

  // The app's keys reach a dialog on the board only while the board shows.
  it('is saved by ⌘S as by Save design, with the text still being typed', async () => {
    document.addEventListener('keydown', appKeydown);
    onTestFinished(() => document.removeEventListener('keydown', appKeydown));
    openNew();
    fireEvent.input(screen.getByLabelText('Design name'), { target: { value: 'Typed' } });
    tool(/Text/);
    pointer('pointerDown', 12, 90);
    const input = await screen.findByLabelText('Text to place');
    input.focus();
    fireEvent.input(input, { target: { value: 'yv' } });
    fireEvent.keyDown(input, { key: 's', metaKey: true });
    await waitFor(() => expect(editor()).toBeNull());
    const [d] = await listDesigns(db);
    expect([d.name, (d.doc.items[0] as DesignText).text]).toEqual(['Typed', 'yv']);
  });

  it('text is placed where clicked, in the chosen colour, size and weight', async () => {
    openNew();
    tool(/Text/);
    fireEvent.click(screen.getByRole('button', { name: 'Colour #f85149' }));
    pointer('pointerDown', 12, 90);
    const input = await screen.findByLabelText('Text to place');
    fireEvent.input(input, { target: { value: 'yv' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(items()).toEqual(['text']);
    await saveAs('Wordmark');
    const t = (await listDesigns(db))[0].doc.items[0] as DesignText;
    expect(t).toMatchObject({ kind: 'text', text: 'yv', x: 12, y: 90, size: 32, color: '#f85149', bold: true });
  });

  // Unprevented, WebKit selected the canvas under a pen stroke, and moved focus
  // off the text box as the press that opened it ended: no text could be typed.
  it.each(['Pen', 'Text', 'Select', 'Eraser'])('a press with the %s tool is prevented', (name) => {
    openNew();
    tool(new RegExp(name));
    expect(pointer('pointerDown', 12, 90)).toBe(false);
  });

  it('text still being typed is placed by a press elsewhere, where it was typed', async () => {
    openNew();
    tool(/Text/);
    pointer('pointerDown', 12, 90);
    const input = await screen.findByLabelText('Text to place');
    input.focus();
    fireEvent.input(input, { target: { value: 'first' } });
    pointer('pointerDown', 100, 20);
    await saveAs('Words');
    expect((await listDesigns(db))[0].doc.items).toEqual([expect.objectContaining({ text: 'first', x: 12, y: 90 })]);
  });

  it('saving places text still being typed', async () => {
    openNew();
    tool(/Text/);
    pointer('pointerDown', 12, 90);
    const input = await screen.findByLabelText('Text to place');
    input.focus();
    fireEvent.input(input, { target: { value: 'typed' } });
    await saveAs('Typed');
    expect((await listDesigns(db))[0].doc.items).toEqual([expect.objectContaining({ text: 'typed' })]);
  });

  const tools: { name: string; act: () => void; want: string[] }[] = [
    { name: 'the eraser removes what it touches', act: () => { tool(/Eraser/); pointer('pointerDown', 20, 20); pointer('pointerUp', 20, 20); }, want: ['path'] },
    { name: 'select then Delete removes it', act: () => { tool(/Select/); pointer('pointerDown', 20, 20); pointer('pointerUp', 20, 20); fireEvent.keyDown(window, { key: 'Delete' }); }, want: ['path'] },
    { name: 'clicking empty space selects nothing', act: () => { tool(/Select/); pointer('pointerDown', 120, 5); pointer('pointerUp', 120, 5); fireEvent.keyDown(window, { key: 'Delete' }); }, want: ['path', 'path'] },
    { name: 'Clear all empties it', act: () => fireEvent.click(screen.getByRole('button', { name: 'Clear all' })), want: [] },
  ];
  it.each(tools)('$name', ({ act, want }) => {
    openNew();
    stroke([10, 20], [40, 20]);
    stroke([10, 100], [40, 100]);
    act();
    expect(items()).toEqual(want);
  });

  it('select and drag moves an item by how far it was dragged', async () => {
    openNew();
    stroke([10, 20], [40, 20]);
    tool(/Select/);
    pointer('pointerDown', 20, 20);
    pointer('pointerMove', 30, 50);
    pointer('pointerUp', 30, 50);
    await saveAs('Moved');
    expect(((await listDesigns(db))[0].doc.items[0] as DesignStroke).points).toEqual([20, 50, 50, 50]);
  });

  it('undo and redo, by button and by keyboard', () => {
    openNew();
    stroke([10, 10], [20, 20]);
    stroke([50, 50], [60, 60]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(items()).toEqual(['path']);
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(items()).toEqual(['path', 'path']);
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    fireEvent.keyDown(window, { key: 'z', metaKey: true });
    expect(items()).toEqual([]);
    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true });
    expect(items()).toEqual(['path']);
    // Redo on Windows and Linux, as on the board.
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true });
    expect(items()).toEqual(['path', 'path']);
  });

  // The stroke was gone but still "selected", so Delete recorded a change to
  // nothing, and that dropped the redo.
  it('Delete after undoing the selected stroke keeps the redo', () => {
    openNew();
    stroke([10, 20], [40, 20]);
    tool(/Select/);
    pointer('pointerDown', 20, 20);
    pointer('pointerUp', 20, 20);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.keyDown(window, { key: 'Delete' });
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(items()).toEqual(['path']);
  });

  const drags: { name: string; label: RegExp; values: string[]; attr: string; before: string }[] = [
    { name: 'the colour picker', label: /Custom colour/, values: ['#111111', '#222222', '#333333'], attr: 'fill', before: '#58a6ff' },
    { name: 'the text size slider', label: /^Text size/, values: ['40', '50', '60'], attr: 'font-size', before: '32' },
  ];
  it.each(drags)('a drag in $name is one undo step', async ({ label, values, attr, before }) => {
    openNew();
    tool(/Text/);
    pointer('pointerDown', 12, 90);
    const input = await screen.findByLabelText('Text to place');
    fireEvent.input(input, { target: { value: 'yv' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    const field = screen.getByLabelText(label);
    for (const value of values) fireEvent.input(field, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(canvas().querySelector('text')!.getAttribute(attr)).toBe(before);
  });

  it('keys pick tools', () => {
    openNew();
    const pressed = () => within(screen.getByRole('group', { name: 'Tool' })).getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent;
    for (const [key, want] of [['t', /Text/], ['e', /Eraser/], ['v', /Select/], ['p', /Pen/]] as const) {
      fireEvent.keyDown(window, { key });
      expect(pressed()).toMatch(want);
    }
  });

  it('a background colour is part of the design', async () => {
    openNew();
    fireEvent.click(screen.getByRole('button', { name: 'Colour #3fb950' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use colour' }));
    await saveAs('Badge');
    expect((await listDesigns(db))[0].doc.background).toBe('#3fb950');
  });
});

describe('closing', () => {
  it('a clean editor closes on Escape and stores nothing', async () => {
    openNew();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(editor()).toBeNull();
    expect(await listDesigns(db)).toEqual([]);
  });

  it('unsaved changes ask first; Keep drawing stays, Discard closes without saving', async () => {
    openNew();
    stroke([10, 10], [20, 20]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Close without saving/);
    fireEvent.click(screen.getByRole('button', { name: 'Keep drawing' }));
    expect(items()).toEqual(['path']);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(editor()).toBeNull();
    expect(await listDesigns(db)).toEqual([]);
  });

  // The app's, which takes it to close the shortcuts dialog over this one.
  it('keeps to itself an Escape a dialog over it has taken', () => {
    openNew();
    const taken = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    taken.preventDefault();
    window.dispatchEvent(taken);
    expect(editor()).not.toBeNull();
  });

  // The board stays mounted behind the Commands tab, and the app draws dialogs
  // such as About over it.
  const covers = [
    { by: 'another tab', cover: () => setAppMode('commands') },
    { by: 'a dialog drawn over it', cover: () => {
      const over = document.body.appendChild(document.createElement('div'));
      over.className = 'modal-overlay';
      onTestFinished(() => over.remove());
    } },
  ];
  describe.each(covers)('under $by', ({ cover }) => {
    it.each([
      { name: 'Escape', press: { key: 'Escape' } },
      { name: 'Delete', press: { key: 'Delete' } },
      { name: 'Backspace', press: { key: 'Backspace' } },
      { name: '⌘Z', press: { key: 'z', metaKey: true } },
    ])('leaves $name alone', ({ press }) => {
      openNew();
      stroke([10, 10], [20, 20]);
      tool(/Select/);
      pointer('pointerDown', 10, 10);
      pointer('pointerUp', 10, 10);
      cover();
      expect(fireEvent.keyDown(document.body, press)).toBe(true);
      expect(editor()).not.toBeNull();
      expect(items()).toEqual(['path']);
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('Escape in the editor does not move the board behind it', async () => {
    const focus = store.focus();
    openNew();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(store.focus()).toBe(focus);
  });
});

describe('designs as component pictures', () => {
  async function componentFromNewDrawing() {
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Brand' } });
    fireEvent.click(screen.getByRole('button', { name: 'Draw…' }));
    stroke([10, 10], [100, 100]);
    await saveAs('Brand mark');
    fireEvent.click(screen.getByRole('button', { name: 'Add to palette' }));
    await waitFor(() => expect(document.querySelector('.component-editor')).toBeNull());
  }

  it('Draw… in the component editor makes a design the component refers to by id', async () => {
    await componentFromNewDrawing();
    const [d] = await listDesigns(db);
    expect(components[0]).toMatchObject({ id: 'brand', design: d.id });
    expect(components[0].icon).toBeUndefined(); // a picture or a design, never both
    const item = within(document.querySelector<HTMLElement>('.palette')!).getByRole('button', { name: 'Brand' });
    expect(decodeURIComponent(item.querySelector('img')!.getAttribute('src')!)).toContain('stroke="#58a6ff"');
  });

  it('redrawing the design redraws the component, without saving the component again', async () => {
    await componentFromNewDrawing();
    const saved = JSON.stringify(components);
    fireEvent.click(screen.getByRole('button', { name: 'Brand mark' }));
    fireEvent.click(screen.getByRole('button', { name: 'Colour #f85149' }));
    stroke([5, 120], [120, 5]);
    await saveAs('Brand mark');
    const item = within(document.querySelector<HTMLElement>('.palette')!).getByRole('button', { name: 'Brand' });
    await waitFor(() => expect(decodeURIComponent(item.querySelector('img')!.getAttribute('src')!)).toContain('stroke="#f85149"'));
    expect(JSON.stringify(components)).toBe(saved);
  });

  it('Escape in the drawing closes only the drawing, not the component editor', async () => {
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    fireEvent.click(screen.getByRole('button', { name: 'Draw…' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(editor()).toBeNull();
    expect(document.querySelector('.component-editor')).not.toBeNull();
  });

  // WebKit leaves the focus on a field when a button is clicked, and the field
  // under the drawing would take the keys meant for it.
  it('takes the keys from the field behind it, and gives them back', async () => {
    fireEvent.click(screen.getByRole('button', { name: '+ New component' }));
    const field = screen.getByLabelText('Name');
    field.focus();
    fireEvent.click(screen.getByRole('button', { name: 'Draw…' }));
    await Promise.resolve();
    expect(editor()!.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(editor()).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it('deleting a design names the components that use it, which fall back to their badge', async () => {
    await componentFromNewDrawing();
    const ask = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete Brand mark' }));
      return screen.getByRole('dialog', { name: 'Delete “Brand mark”?' });
    };
    await waitFor(() => expect(document.activeElement).toBe(within(ask()).getByRole('button', { name: 'Keep it' })));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    const dialog = ask();
    expect(dialog.textContent).toContain('Brand');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await listDesigns(db)).toEqual([]);
    // With no picture its badge joins its accessible name, so find it by its label.
    const item = within(document.querySelector<HTMLElement>('.palette')!).getByText('Brand').closest('button')!;
    expect(item.querySelector('img')).toBeNull();
    expect(item.querySelector('.node-badge')).not.toBeNull();
  });
});
