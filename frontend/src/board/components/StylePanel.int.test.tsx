// The floating colour panel, end to end under jsdom with the real store and
// PGlite: select a box, colour it, undo, reset; and the toolbar's "Use fill
// colour", which fills every component with its own colour.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import { getEntry } from '../catalog/registry';
import { hasChildren } from '../model/hierarchy';
import { KIND_COLORS } from '../render/boxColors';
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
  store.setMode('edit');
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

const panel = () => document.querySelector('.style-panel');
const card = (id: string) => document.querySelector<HTMLElement>(`.node-card[data-node-id="${id}"]`)!;
/** On the open level: a box holding none (with a component), another box, and one holding boxes. */
function boxes() {
  const ids = [...document.querySelectorAll<HTMLElement>('.node-card:not(.node-group):not(.ghost)')].map((c) => c.dataset.nodeId!);
  const h = store.hierarchy();
  const leaves = ids.filter((id) => !hasChildren(h, id) && getEntry(h.byId.get(id)!.catalogId));
  const first = leaves[0];
  return { first, twin: ids.find((id) => id !== first), parent: ids.find((id) => hasChildren(h, id)) };
}
const kindColor = (id: string) => KIND_COLORS[getEntry(el(id).catalogId)!.kind];
const fillBox = () => screen.getByRole('checkbox', { name: 'Use fill colour' }) as HTMLInputElement;
const fillOf = (id: string) => card(id).style.getPropertyValue('--node-fill');
const el = (id: string) => store.board()!.elements.find((e) => e.id === id)!;
const select = (id: string) => store.setSelection({ kind: 'element', id });

describe('the colour panel', () => {
  it('shows only while a box is selected', () => {
    expect(panel()).toBeNull();
    select(boxes().first);
    expect(panel()).not.toBeNull();
    store.setSelection(null);
    expect(panel()).toBeNull();
  });

  // Open, it hides part of a narrow canvas.
  it('folds to its header, and stays folded for arrows too', () => {
    const radios = () => panel()!.querySelectorAll('[role="radio"]').length;
    select(boxes().first);
    fireEvent.click(screen.getByRole('button', { name: 'Style ▾' }));
    expect(radios()).toBe(0);
    store.setSelection({ kind: 'relation', id: store.board()!.relations[0].id });
    expect(panel()!.getAttribute('aria-label')).toBe('Arrow style');
    expect(radios()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Style ▸' }));
    expect(radios()).toBeGreaterThan(0);
  });

  const swatches: { row: 'Background' | 'Stroke'; color: string; key: 'fill' | 'stroke'; css: string }[] = [
    { row: 'Background', color: '#a5d8ff', key: 'fill', css: '--node-fill' },
    { row: 'Stroke', color: '#e03131', key: 'stroke', css: '--node-stroke' },
  ];
  it.each(swatches)('a $row swatch colours only this box, and undoes', ({ row, color, key, css }) => {
    const { first, twin } = boxes();
    select(first);
    fireEvent.click(screen.getByRole('radio', { name: `${row}: ${color}` }));
    expect(el(first)[key]).toBe(color);
    expect(card(first).style.getPropertyValue(css)).toBe(color);
    expect(screen.getByRole('radio', { name: `${row}: ${color}` }).getAttribute('aria-checked')).toBe('true');
    if (twin) expect(card(twin).style.getPropertyValue(css)).toBe('');
    store.undo();
    expect(el(first)[key]).toBeUndefined();
  });

  // A step that changes nothing made Undo seem broken, and dropped the redo.
  it('clicking the swatch already chosen is no undo step', () => {
    const { first } = boxes();
    select(first);
    fireEvent.click(screen.getByRole('radio', { name: 'Stroke: #e03131' }));
    store.undo();
    fireEvent.click(screen.getByRole('radio', { name: 'Stroke: default' }));
    store.redo();
    expect(el(first).stroke).toBe('#e03131');
  });

  it("the toolbar's 'Use fill colour' fills every component, never a container, and undoes", () => {
    const { first, parent } = boxes();
    expect(fillBox().checked).toBe(false);
    expect(fillOf(first)).toBe('');
    fireEvent.click(fillBox());
    expect(store.board()!.fillComponents).toBe(true);
    expect(fillBox().checked).toBe(true);
    expect(fillOf(first)).toBe(kindColor(first));
    expect(card(first).style.getPropertyValue('--node-ink')).not.toBe('');
    expect(parent).toBeDefined();
    expect(fillOf(parent!)).toBe('');
    fireEvent.click(fillBox());
    expect(store.board()!.fillComponents).toBe(false);
    expect(fillOf(first)).toBe('');
    store.undo();
    expect(store.board()!.fillComponents).toBe(true);
  });

  // The muted line is 11px text: it keeps its grey only where the grey reads on the fill.
  const muted: { fill: string; ink: string; muted: string }[] = [
    { fill: '#a371f7', ink: '#0d1117', muted: '#0d1117' },
    { fill: '#ffec99', ink: '#0d1117', muted: '#424a53' },
  ];
  it.each(muted)('on a $fill fill the secondary text is $muted', ({ fill, ink, muted: want }) => {
    const { first } = boxes();
    store.edit({ type: 'setBoxColors', ids: [first], fill });
    expect(card(first).style.getPropertyValue('--node-ink')).toBe(ink);
    expect(card(first).style.getPropertyValue('--node-muted')).toBe(want);
  });

  it("is in the toolbar, so it needs no selection", () => {
    expect(panel()).toBeNull();
    expect(fillBox().closest('.board-toolbar')).not.toBeNull();
  });

  it("a box's own background beats the fill; default hands it back", () => {
    const { first } = boxes();
    fireEvent.click(fillBox());
    select(first);
    fireEvent.click(screen.getByRole('radio', { name: 'Background: #ffec99' }));
    expect(fillOf(first)).toBe('#ffec99');
    fireEvent.click(screen.getByRole('radio', { name: 'Background: default' }));
    expect(el(first).fill).toBeUndefined();
    expect(fillOf(first)).toBe(kindColor(first));
  });

  const boxed: { what: string; which: 'first' | 'parent' }[] = [
    { what: 'a component', which: 'first' },
    { what: 'a container', which: 'parent' },
  ];
  it.each(boxed)('in icon style $what takes a background on its icon', ({ which }) => {
    const id = boxes()[which]!;
    store.edit({ type: 'setNodeStyle', style: 'icon' });
    const before = fillOf(id);
    select(id);
    fireEvent.click(screen.getByRole('radio', { name: 'Background: #a5d8ff' }));
    expect(el(id).fill).toBe('#a5d8ff');
    expect(fillOf(id)).toBe('#a5d8ff');
    expect(card(id).classList.contains('filled')).toBe(true);
    store.undo();
    expect(fillOf(id)).toBe(before);
  });

  it('icon style fills components by default; unticking holds, and cards stay as they were', () => {
    const { first, parent } = boxes();
    store.edit({ type: 'setNodeStyle', style: 'icon' });
    expect(fillBox().checked).toBe(true);
    expect(fillOf(first)).toBe(kindColor(first));
    expect(card(first).classList.contains('filled')).toBe(true);
    expect(fillOf(parent!)).toBe('');
    store.edit({ type: 'setNodeStyle', style: 'card' });
    expect(fillBox().checked).toBe(false);
    expect(fillOf(first)).toBe('');
    store.edit({ type: 'setNodeStyle', style: 'icon' });
    fireEvent.click(fillBox());
    expect(fillBox().checked).toBe(false);
    expect(fillOf(first)).toBe('');
    store.edit({ type: 'setNodeStyle', style: 'card' });
    store.edit({ type: 'setNodeStyle', style: 'icon' });
    expect(fillOf(first)).toBe('');
  });

  // The default is the theme's (or the component's) colour; transparent is none at all.
  it('a transparent background is not the default', () => {
    const { first } = boxes();
    fireEvent.click(fillBox());
    select(first);
    fireEvent.click(screen.getByRole('radio', { name: 'Background: transparent' }));
    expect(el(first).fill).toBe('transparent');
    expect(fillOf(first)).toBe('transparent');
    expect(card(first).classList.contains('see-through')).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Background: default' }));
    expect(fillOf(first)).toBe(kindColor(first));
  });

  const frames: { style: 'card' | 'icon' }[] = [{ style: 'card' }, { style: 'icon' }];
  it.each(frames)("bird's-eye, $style style: a container's frame takes transparent and sharp", ({ style }) => {
    const { parent } = boxes();
    store.edit({ type: 'setNodeStyle', style });
    store.setView('birdseye');
    select(parent!);
    fireEvent.click(screen.getByRole('radio', { name: 'Background: transparent' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Corners: Sharp' }));
    expect(card(parent!).classList.contains('node-group')).toBe(true);
    expect(card(parent!).style.getPropertyValue('--group-bg')).toBe('transparent');
    expect(card(parent!).getAttribute('data-corners')).toBe('sharp');
  });

  it.each(frames)('in $style style a box turns sharp and back, one undo step each', ({ style }) => {
    const { first, twin } = boxes();
    store.edit({ type: 'setNodeStyle', style });
    select(first);
    const radio = (name: string) => screen.getByRole('radio', { name: `Corners: ${name}` });
    expect(radio('Round').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(radio('Sharp'));
    expect(el(first).corners).toBe('sharp');
    expect(card(first).getAttribute('data-corners')).toBe('sharp');
    expect(card(twin!).getAttribute('data-corners')).toBeNull();
    fireEvent.click(radio('Round'));
    expect(el(first).corners).toBeUndefined();
    expect(card(first).getAttribute('data-corners')).toBeNull();
    store.undo();
    expect(el(first).corners).toBe('sharp');
  });

  it('the picker takes any colour, as one undo step however long it is dragged', () => {
    const { first } = boxes();
    select(first);
    const before = store.board();
    const picker = screen.getByLabelText('Background: any colour') as HTMLInputElement;
    for (const v of ['#102030', '#203040', '#304050']) fireEvent.input(picker, { target: { value: v } });
    expect(el(first).fill).toBe('#304050');
    store.undo();
    expect(store.board()).toEqual(before);
  });

  const sessions: { row: 'Background' | 'Stroke'; key: 'fill' | 'stroke'; ends: 'change' | 'click' }[] = [
    { row: 'Background', key: 'fill', ends: 'change' },
    { row: 'Background', key: 'fill', ends: 'click' },
    { row: 'Stroke', key: 'stroke', ends: 'change' },
    { row: 'Stroke', key: 'stroke', ends: 'click' },
  ];
  it.each(sessions)('$row picker: a use ended by $ends is undone on its own', ({ row, key, ends }) => {
    const { first } = boxes();
    select(first);
    const picker = () => screen.getByLabelText(`${row}: any colour`) as HTMLInputElement;
    for (const v of ['#102030', '#203040']) fireEvent.input(picker(), { target: { value: v } });
    // The picker closes with its colour (change), or is opened again (click).
    fireEvent[ends](picker());
    fireEvent.input(picker(), { target: { value: '#304050' } });
    store.undo();
    expect(el(first)[key]).toBe('#203040');
  });

  it('"Clear my colours" drops the box\'s own', () => {
    const { first } = boxes();
    store.edit({ type: 'setBoxColors', ids: [first], fill: '#abc', stroke: '#def' });
    select(first);
    fireEvent.click(screen.getByRole('button', { name: 'Clear my colours' }));
    expect(el(first).fill).toBeUndefined();
    expect(el(first).stroke).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Clear my colours' })).toBeNull();
  });

  it('a press on the panel does not pan or let go of the box', () => {
    const { first } = boxes();
    select(first);
    fireEvent.pointerDown(panel()!, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(window, { clientX: 20, clientY: 20 });
    expect(store.selection()).toEqual({ kind: 'element', id: first });
  });
});
