import { afterEach, describe, expect, it } from 'vitest';
import type { CustomComponent } from '../../types';
import { customLatencies, customUsedBy, defaultBadge, setCustomComponents, setDesignIcons, slugFor, toEntry } from './custom';
import { allEntries, entryIcon, getEntry, instantiate, paletteGroups, searchEntries } from './registry';

const ledger: CustomComponent = {
  id: 'ledger', label: 'Ledger DB', kind: 'db', level: 'container', latencyMs: 30,
  protocols: ['sql'], iconUrl: 'data:image/png;base64,AAAA',
  defaults: [{ id: 'd1', name: 'stamp', ops: [{ op: 'setHeader', args: { name: 'x-ledger', value: '1' } }] }],
};
const plain: CustomComponent = { id: 'relay', label: 'relay', kind: 'service', level: 'component', category: 'Edge' };

afterEach(() => {
  setCustomComponents([]);
  setDesignIcons(new Map());
});

describe('defaultBadge', () => {
  it.each([
    ['Ledger DB', 'LD'],
    ['payments', 'PAY'],
    ['order-event-bus', 'OEB'],
    ['a b c d e', 'ABC'],
    ['Cache 🔥', 'C🔥'],
    ['ab🚀cd', 'AB🚀'],
    ['   ', '?'],
  ])('%j → %s', (label, want) => expect(defaultBadge(label)).toBe(want));
});

describe('slugFor', () => {
  const cases: { label: string; taken?: string[]; want: string }[] = [
    { label: 'Ledger DB', want: 'ledger-db' },
    { label: '  Billing / Invoices (v2) ', want: 'billing-invoices-v2' },
    { label: 'Ünïcode only ✨', want: 'n-code-only' },
    { label: '✨✨', want: 'component' },
    { label: 'ledger', taken: ['ledger', 'ledger-2'], want: 'ledger-3' },
    { label: 'x'.repeat(80), taken: ['x'.repeat(44)], want: 'x'.repeat(44) + '-2' },
  ];
  it.each(cases)('$label → $want', ({ label, taken, want }) => {
    const id = slugFor(label, new Set(taken));
    expect(id).toBe(want);
    expect(id).toMatch(/^[a-z0-9-]{1,48}$/); // what Go accepts
  });
});

describe('toEntry', () => {
  const cases: { name: string; c: CustomComponent; check: (e: ReturnType<typeof toEntry>) => void }[] = [
    { name: 'is namespaced under custom.', c: ledger, check: (e) => expect(e.id).toBe('custom.ledger') },
    { name: 'is in the custom provider', c: ledger, check: (e) => expect(e.provider).toBe('custom') },
    { name: 'derives a badge when none is given', c: ledger, check: (e) => expect(e.badge).toBe('LD') },
    { name: 'keeps a given badge', c: { ...ledger, badge: 'L' }, check: (e) => expect(e.badge).toBe('L') },
    { name: 'files an uncategorised one under Components', c: ledger, check: (e) => expect(e.category).toBe('Components') },
    { name: 'keeps a category', c: plain, check: (e) => expect(e.category).toBe('Edge') },
    { name: 'strips ids from defaults; placement gives fresh ones', c: ledger, check: (e) => expect(e.defaults[0]).not.toHaveProperty('id') },
    { name: 'no latency means none', c: plain, check: (e) => expect(e.latencyMs).toBe(0) },
    { name: 'carries the icon', c: ledger, check: (e) => expect(e.iconUrl).toMatch(/^data:image\/png/) },
    { name: 'no icon is undefined, not empty', c: plain, check: (e) => expect(e.iconUrl).toBeUndefined() },
  ];
  it.each(cases)('$name', ({ c, check }) => check(toEntry(c)));
});

describe('in the registry', () => {
  it('is found by id, searched, and drawn with its own icon', () => {
    expect(getEntry('custom.ledger')).toBeUndefined();
    setCustomComponents([ledger, plain]);
    expect(getEntry('custom.ledger')?.label).toBe('Ledger DB');
    expect(allEntries().map((e) => e.id)).toContain('custom.relay');
    expect(searchEntries('ledger').map((e) => e.id)).toEqual(['custom.ledger']);
    expect(entryIcon(getEntry('custom.ledger'))).toEqual({ url: ledger.iconUrl, plate: false });
    expect(entryIcon(getEntry('custom.relay'))).toBeUndefined();
  });

  it('comes first in the palette, grouped by its categories', () => {
    setCustomComponents([ledger, plain]);
    const groups = paletteGroups(allEntries());
    expect(groups[0].provider.label).toBe('My components');
    expect(groups[0].categories.map((c) => c.name)).toEqual(['Components', 'Edge']);
    expect(groups.map((g) => g.provider.id)).toEqual(['custom', 'aws', 'k8s', 'generic', 'tech']);
  });

  it('is left out of the palette when there are none', () => {
    expect(paletteGroups(allEntries()).map((g) => g.provider.id)).toEqual(['aws', 'k8s', 'generic', 'tech']);
  });

  it('places like a built-in: defaults copied with fresh ids', () => {
    setCustomComponents([ledger]);
    const e = instantiate(getEntry('custom.ledger')!, {
      parentLevel: null, x: 0, y: 0, takenElementIds: new Set(), takenTransformIds: new Set(['stamp']),
    });
    expect(e.catalogId).toBe('custom.ledger');
    expect(e.transforms?.[0].id).not.toBe('stamp');
    expect(e.transforms?.[0].ops?.[0].args).toEqual({ name: 'x-ledger', value: '1' });
  });

  it('reports latencies for the worker', () => {
    setCustomComponents([ledger, plain]);
    expect(customLatencies()).toEqual({ 'custom.ledger': 30, 'custom.relay': 0 });
  });
});

describe('customUsedBy', () => {
  const cases: { name: string; loaded: CustomComponent[]; elements: { catalogId?: string; name: string }[]; want: { id: string; label: string }[] }[] = [
    { name: 'none on a built-in board', loaded: [ledger], elements: [{ catalogId: 'aws.s3', name: 'S3' }, { name: 'free' }], want: [] },
    { name: 'named by the component', loaded: [ledger], elements: [{ catalogId: 'custom.ledger', name: 'Primary ledger' }], want: [{ id: 'custom.ledger', label: 'Ledger DB' }] },
    { name: 'once each', loaded: [ledger], elements: [{ catalogId: 'custom.ledger', name: 'a' }, { catalogId: 'custom.ledger', name: 'b' }], want: [{ id: 'custom.ledger', label: 'Ledger DB' }] },
    { name: 'a deleted one by its first box', loaded: [], elements: [{ catalogId: 'custom.gone', name: 'Old thing' }], want: [{ id: 'custom.gone', label: 'Old thing' }] },
  ];
  it.each(cases)('$name', ({ loaded, elements, want }) => {
    setCustomComponents(loaded);
    expect(customUsedBy(elements)).toEqual(want);
  });
});

describe('a component drawn from a design', () => {
  const drawn: CustomComponent = { id: 'mark', label: 'Mark', kind: 'service', level: 'container', design: 'd1' };
  const cases: { name: string; icons: [string, string][]; c: CustomComponent; want: string | undefined }[] = [
    { name: 'shows its design', icons: [['d1', 'data:image/svg+xml,A']], c: drawn, want: 'data:image/svg+xml,A' },
    { name: 'a missing design shows the badge, not the upload', icons: [], c: { ...drawn, iconUrl: 'data:image/png,X' }, want: undefined },
    { name: 'no design uses the upload', icons: [['d1', 'data:A']], c: { ...drawn, design: undefined, iconUrl: 'data:image/png,X' }, want: 'data:image/png,X' },
  ];
  it.each(cases)('$name', ({ icons, c, want }) => {
    setDesignIcons(new Map(icons));
    setCustomComponents([c]);
    expect(getEntry('custom.mark')?.iconUrl).toBe(want);
  });

  it('redrawing the design updates the entry, without reloading components', () => {
    setCustomComponents([drawn]);
    setDesignIcons(new Map([['d1', 'data:v1']]));
    expect(getEntry('custom.mark')?.iconUrl).toBe('data:v1');
    setDesignIcons(new Map([['d1', 'data:v2']]));
    expect(getEntry('custom.mark')?.iconUrl).toBe('data:v2');
  });
});
