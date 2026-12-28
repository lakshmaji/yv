import { describe, expect, it } from 'vitest';
import { cleanName, emptyDoc, MAX_ITEMS, MAX_POINTS, MAX_TEXT, sanitizeDoc, type DesignDoc, type DesignItem } from './doc';
import { applyDesignEdit, commitDesign, hitItem, MAX_UNDO, redoDesign, startDesignHistory, undoDesign, type DesignEdit } from './edits';
import { simplify } from './simplify';
import { toDesign } from './pointer';
import { designDataUrl, designSvg, strokePath } from './svg';

const stroke = (id: string, points: number[], extra: Partial<DesignItem> = {}): DesignItem =>
  ({ kind: 'stroke', id, points, color: '#112233', width: 4, ...extra }) as DesignItem;
const text = (id: string, extra: Partial<DesignItem> = {}): DesignItem =>
  ({ kind: 'text', id, x: 10, y: 40, text: 'Hi', size: 20, color: '#ffffff', ...extra }) as DesignItem;
const doc = (...items: DesignItem[]): DesignDoc => ({ v: 1, items });

describe('sanitizeDoc', () => {
  const cases: { name: string; raw: unknown; check: (d: DesignDoc) => void }[] = [
    { name: 'garbage becomes an empty doc', raw: 'nope', check: (d) => expect(d).toEqual(emptyDoc()) },
    { name: 'null becomes an empty doc', raw: null, check: (d) => expect(d).toEqual(emptyDoc()) },
    { name: 'a good doc survives intact', raw: doc(stroke('a', [1, 2, 3, 4]), text('b')), check: (d) => expect(d).toEqual(doc(stroke('a', [1, 2, 3, 4]), text('b'))) },
    { name: 'bad colour → black', raw: doc(stroke('a', [1, 2], { color: 'red;background:url(x)' })), check: (d) => expect(d.items[0]).toMatchObject({ color: '#000000' }) },
    { name: 'bad background dropped', raw: { items: [], background: 'url(javascript:x)' }, check: (d) => expect(d).not.toHaveProperty('background') },
    { name: 'good background kept', raw: { items: [], background: '#abc' }, check: (d) => expect(d.background).toBe('#abc') },
    { name: 'unknown kinds dropped', raw: { items: [{ kind: 'image', href: 'http://x' }, stroke('a', [1, 1])] }, check: (d) => expect(d.items.map((i) => i.id)).toEqual(['a']) },
    { name: 'a stroke with no points dropped', raw: doc(stroke('a', [])), check: (d) => expect(d.items).toEqual([]) },
    { name: 'an odd trailing coordinate dropped', raw: doc(stroke('a', [1, 2, 3])), check: (d) => expect((d.items[0] as { points: number[] }).points).toEqual([1, 2]) },
    { name: 'non-numbers become 0', raw: doc(stroke('a', [1, 'x' as unknown as number, NaN, Infinity])), check: (d) => expect((d.items[0] as { points: number[] }).points).toEqual([1, 0, 0, 0]) },
    { name: 'coordinates clamped', raw: doc(stroke('a', [1e9, -1e9])), check: (d) => expect((d.items[0] as { points: number[] }).points).toEqual([256, -128]) },
    { name: 'width clamped', raw: doc(stroke('a', [1, 1], { width: 999 })), check: (d) => expect(d.items[0]).toMatchObject({ width: 48 }) },
    { name: 'points bounded', raw: doc(stroke('a', Array(MAX_POINTS * 2 + 10).fill(1))), check: (d) => expect((d.items[0] as { points: number[] }).points).toHaveLength(MAX_POINTS * 2) },
    { name: 'items bounded', raw: { items: Array.from({ length: MAX_ITEMS + 5 }, (_, i) => stroke(`s${i}`, [1, 1])) }, check: (d) => expect(d.items).toHaveLength(MAX_ITEMS) },
    { name: 'blank text dropped', raw: doc(text('a', { text: '   ' } as Partial<DesignItem>)), check: (d) => expect(d.items).toEqual([]) },
    { name: 'long text cut', raw: doc(text('a', { text: 'x'.repeat(200) } as Partial<DesignItem>)), check: (d) => expect((d.items[0] as { text: string }).text).toHaveLength(MAX_TEXT) },
    { name: 'bold only when true', raw: doc(text('a', { bold: 'yes' } as unknown as Partial<DesignItem>)), check: (d) => expect(d.items[0]).not.toHaveProperty('bold') },
    { name: 'bad ids replaced', raw: doc(stroke('<x>', [1, 1])), check: (d) => expect(d.items[0].id).toBe('i0') },
    { name: 'duplicate ids made unique', raw: doc(stroke('a', [1, 1]), stroke('a', [2, 2])), check: (d) => expect(new Set(d.items.map((i) => i.id)).size).toBe(2) },
  ];
  it.each(cases)('$name', ({ raw, check }) => check(sanitizeDoc(raw)));
});

describe('cleanName', () => {
  it.each([
    ['  Logo ', 'Logo'],
    ['', 'Untitled design'],
    ['x'.repeat(100), 'x'.repeat(64)],
  ])('%j → %j', (raw, want) => expect(cleanName(raw)).toBe(want));
});

describe('simplify', () => {
  const cases: { name: string; points: number[]; want: number[] }[] = [
    { name: 'one point kept', points: [1, 1], want: [1, 1] },
    { name: 'two points kept', points: [0, 0, 5, 5], want: [0, 0, 5, 5] },
    { name: 'collinear middle dropped', points: [0, 0, 1, 1, 2, 2, 3, 3], want: [0, 0, 3, 3] },
    { name: 'a corner kept', points: [0, 0, 5, 0, 10, 0, 10, 5, 10, 10], want: [0, 0, 10, 0, 10, 10] },
    { name: 'jitter under epsilon dropped', points: [0, 0, 5, 0.1, 10, 0], want: [0, 0, 10, 0] },
    { name: 'a closed loop keeps its far side', points: [0, 0, 10, 0, 10, 10, 0, 10, 0, 0], want: [0, 0, 10, 0, 10, 10, 0, 10, 0, 0] },
  ];
  it.each(cases)('$name', ({ points, want }) => expect(simplify(points)).toEqual(want));
});

describe('strokePath', () => {
  it.each([
    ['empty', [], ''],
    ['a dot', [3, 4], 'M3 4l0 0'],
    ['a line', [0, 0, 10, 5], 'M0 0L10 5'],
    ['a curve through midpoints', [0, 0, 10, 0, 10, 10], 'M0 0Q10 0 10 5L10 10'],
  ] as [string, number[], string][])('%s', (_n, pts, want) => expect(strokePath(pts)).toBe(want));
});

describe('designSvg', () => {
  const cases: { name: string; d: DesignDoc; has?: string[]; lacks?: string[] }[] = [
    { name: 'a square viewBox', d: doc(), has: ['viewBox="0 0 128 128"', 'xmlns="http://www.w3.org/2000/svg"'] },
    { name: 'a stroke is a round path', d: doc(stroke('a', [0, 0, 10, 10])), has: ['<path d="M0 0L10 10"', 'stroke="#112233"', 'stroke-linecap="round"'] },
    { name: 'text is escaped', d: doc(text('a', { text: '<script>alert("x")</script>&' } as Partial<DesignItem>)), has: ['&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;'], lacks: ['<script'] },
    { name: 'bold text', d: doc(text('a', { bold: true } as Partial<DesignItem>)), has: ['font-weight="700"'] },
    { name: 'a font stack that exists on Linux', d: doc(text('a')), has: ['Ubuntu', 'DejaVu Sans'] },
    { name: 'a background', d: { ...doc(), background: '#ff0000' }, has: ['<rect width="128" height="128" rx="16" fill="#ff0000"/>'] },
    { name: 'an unchecked colour cannot get in', d: doc(stroke('a', [0, 0], { color: '"/><script>x</script>' })), has: ['stroke="#000000"'], lacks: ['<script'] },
  ];
  it.each(cases)('$name', ({ d, has = [], lacks = [] }) => {
    const svg = designSvg(d);
    for (const h of has) expect(svg).toContain(h);
    for (const l of lacks) expect(svg).not.toContain(l);
  });

  it('draws later items on top', () => {
    const svg = designSvg(doc(stroke('a', [0, 0]), text('b')));
    expect(svg.indexOf('<path')).toBeLessThan(svg.indexOf('<text'));
  });

  it('a data URL for <img>', () => {
    expect(designDataUrl(doc())).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
  });
});

describe('applyDesignEdit', () => {
  const base = doc(stroke('a', [0, 0, 10, 10]), text('b'), stroke('c', [5, 5]));
  const cases: { name: string; e: DesignEdit; check: (d: DesignDoc) => void }[] = [
    { name: 'add goes on top', e: { type: 'add', item: text('d') }, check: (d) => expect(d.items.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']) },
    { name: 'remove several', e: { type: 'remove', ids: ['a', 'c'] }, check: (d) => expect(d.items.map((i) => i.id)).toEqual(['b']) },
    { name: 'move a stroke shifts every point', e: { type: 'move', ids: ['a'], dx: 1, dy: 2 }, check: (d) => expect((d.items[0] as { points: number[] }).points).toEqual([1, 2, 11, 12]) },
    { name: 'move text shifts its anchor', e: { type: 'move', ids: ['b'], dx: -5, dy: 5 }, check: (d) => expect(d.items[1]).toMatchObject({ x: 5, y: 45 }) },
    { name: 'update a colour', e: { type: 'update', id: 'b', patch: { color: '#000' } }, check: (d) => expect(d.items[1]).toMatchObject({ color: '#000', text: 'Hi' }) },
    { name: 'to front', e: { type: 'raise', id: 'a', to: 'front' }, check: (d) => expect(d.items.map((i) => i.id)).toEqual(['b', 'c', 'a']) },
    { name: 'to back', e: { type: 'raise', id: 'c', to: 'back' }, check: (d) => expect(d.items.map((i) => i.id)).toEqual(['c', 'a', 'b']) },
    { name: 'raise a missing id is a no-op', e: { type: 'raise', id: 'zz', to: 'front' }, check: (d) => expect(d).toBe(base) },
    { name: 'set a background', e: { type: 'background', color: '#fff' }, check: (d) => expect(d.background).toBe('#fff') },
    { name: 'clear a background', e: { type: 'background' }, check: (d) => expect(d).not.toHaveProperty('background') },
    { name: 'clear removes everything', e: { type: 'clear' }, check: (d) => expect(d.items).toEqual([]) },
  ];
  it.each(cases)('$name', ({ e, check }) => {
    const before = JSON.stringify(base);
    check(applyDesignEdit(base, e));
    expect(JSON.stringify(base), 'the input is not mutated').toBe(before);
  });
});

describe('history', () => {
  it('undoes and redoes, and a new edit drops the redo stack', () => {
    let h = startDesignHistory(emptyDoc());
    h = commitDesign(h, { type: 'add', item: stroke('a', [1, 1]) });
    h = commitDesign(h, { type: 'add', item: stroke('b', [2, 2]) });
    h = undoDesign(h);
    expect(h.present.items.map((i) => i.id)).toEqual(['a']);
    h = redoDesign(h);
    expect(h.present.items.map((i) => i.id)).toEqual(['a', 'b']);
    h = undoDesign(undoDesign(h));
    expect(h.present.items).toEqual([]);
    expect(undoDesign(h)).toBe(h);
    h = commitDesign(h, { type: 'add', item: text('t') });
    expect(h.future).toEqual([]);
    expect(redoDesign(h)).toBe(h);
  });

  const nothing: { name: string; edit: DesignEdit }[] = [
    { name: 'removing what is not there', edit: { type: 'remove', ids: ['gone'] } },
    { name: 'moving what is not there', edit: { type: 'move', ids: ['gone'], dx: 1, dy: 1 } },
    { name: 'moving by nothing', edit: { type: 'move', ids: ['a'], dx: 0, dy: 0 } },
    { name: 'changing what is not there', edit: { type: 'update', id: 'gone', patch: { color: '#000000' } } },
    { name: 'setting the colour it has', edit: { type: 'update', id: 'a', patch: { color: '#112233' } } },
    { name: 'raising what is not there', edit: { type: 'raise', id: 'gone', to: 'front' } },
    { name: 'raising what is in front', edit: { type: 'raise', id: 'b', to: 'front' } },
    { name: 'sending back what is at the back', edit: { type: 'raise', id: 'a', to: 'back' } },
    { name: 'no background on a design without one', edit: { type: 'background' } },
  ];
  it.each(nothing)('$name is not an undo step, and keeps the redo', ({ edit }) => {
    let h = startDesignHistory(doc(stroke('a', [1, 1]), stroke('b', [2, 2])));
    h = undoDesign(commitDesign(h, { type: 'add', item: stroke('c', [3, 3]) }));
    expect(commitDesign(h, edit)).toBe(h);
  });

  it('clearing an empty design is not an undo step', () => {
    const h = startDesignHistory(emptyDoc());
    expect(commitDesign(h, { type: 'clear' })).toBe(h);
  });

  it('edits with the same key in a row are one undo step', () => {
    let h = startDesignHistory(doc(stroke('a', [1, 1])));
    h = commitDesign(h, { type: 'update', id: 'a', patch: { color: '#000001' } }, 'color:a');
    h = commitDesign(h, { type: 'update', id: 'a', patch: { color: '#000002' } }, 'color:a');
    expect(h.past).toHaveLength(1);
    // Anything else ends the run, an undo included.
    h = redoDesign(undoDesign(h));
    h = commitDesign(h, { type: 'update', id: 'a', patch: { color: '#000003' } }, 'color:a');
    expect(h.past).toHaveLength(2);
  });

  it('keeps at most MAX_UNDO steps', () => {
    let h = startDesignHistory(emptyDoc());
    for (let i = 0; i < MAX_UNDO + 20; i++) h = commitDesign(h, { type: 'add', item: stroke(`s${i}`, [i, i]) });
    expect(h.past).toHaveLength(MAX_UNDO);
  });
});

describe('hitItem', () => {
  const d = doc(stroke('line', [0, 0, 100, 0], { width: 2 }), text('label', { x: 10, y: 60, size: 20, text: 'ABCD' } as Partial<DesignItem>), stroke('dot', [50, 100]));
  const cases: { name: string; x: number; y: number; want: string | null }[] = [
    { name: 'on a line', x: 50, y: 0, want: 'line' },
    { name: 'near a line', x: 50, y: 3.5, want: 'line' },
    { name: 'past a line', x: 50, y: 10, want: null },
    { name: 'inside text', x: 20, y: 50, want: 'label' },
    { name: 'above text', x: 20, y: 30, want: null },
    { name: 'on a dot', x: 51, y: 101, want: 'dot' },
    { name: 'empty space', x: 120, y: 120, want: null },
  ];
  it.each(cases)('$name', ({ x, y, want }) => expect(hitItem(d, x, y)?.id ?? null).toBe(want));

  it('takes the topmost', () => {
    const over = doc(stroke('under', [0, 0, 10, 0]), stroke('over', [0, 0, 10, 0]));
    expect(hitItem(over, 5, 0)?.id).toBe('over');
  });
});

describe('toDesign', () => {
  const r = { left: 100, top: 50, width: 512, height: 512 };
  const cases: { name: string; rect?: typeof r; x: number; y: number; want: { x: number; y: number } }[] = [
    { name: 'top-left corner', x: 100, y: 50, want: { x: 0, y: 0 } },
    { name: 'centre', x: 356, y: 306, want: { x: 64, y: 64 } },
    { name: 'bottom-right corner', x: 612, y: 562, want: { x: 128, y: 128 } },
    { name: 'outside stays outside (a stroke may leave the canvas)', x: 50, y: 50, want: { x: -12.5, y: 0 } },
    { name: 'at the drawn size', rect: { left: 0, top: 0, width: 128, height: 128 }, x: 10.123, y: 20, want: { x: 10.12, y: 20 } },
    { name: 'a zero-size canvas does not divide by zero', rect: { left: 0, top: 0, width: 0, height: 0 }, x: 1, y: 1, want: { x: 128, y: 128 } },
  ];
  it.each(cases)('$name', ({ rect = r, x, y, want }) => expect(toDesign(rect, x, y)).toEqual(want));
});
