import { describe, expect, it } from 'vitest';
import { diffPackets, type Change } from './diff';
import type { SimPacket } from '../sim/trace';

const base = (): SimPacket => ({
  id: 'p', lane: 0, kind: 'request', protocol: 'http',
  headers: { host: 'x' }, body: { items: [{ qty: 1 }], note: 'n' }, meta: {},
});

describe('diffPackets', () => {
  const cases: { name: string; change: (p: SimPacket) => void; want: Change[] }[] = [
    { name: 'no change', change: () => {}, want: [] },
    { name: 'header added', change: (p) => { p.headers!['x-id'] = '1'; }, want: [{ path: 'headers.x-id', kind: 'added', after: '1' }] },
    { name: 'header removed', change: (p) => { delete p.headers!.host; }, want: [{ path: 'headers.host', kind: 'removed', before: 'x' }] },
    { name: 'nested array value', change: (p) => { (p.body as any).items[0].qty = 2; },
      want: [{ path: 'body.items[0].qty', kind: 'changed', before: 1, after: 2 }] },
    { name: 'array grows', change: (p) => { (p.body as any).items.push({ qty: 5 }); },
      want: [{ path: 'body.items[1]', kind: 'added', after: { qty: 5 } }] },
    { name: 'status set', change: (p) => { p.status = 401; }, want: [{ path: 'status', kind: 'added', after: 401 }] },
    { name: 'kind changes', change: (p) => { p.kind = 'response'; }, want: [{ path: 'kind', kind: 'changed', before: 'request', after: 'response' }] },
    { name: 'type change object → string', change: (p) => { p.body = 'text'; },
      want: [{ path: 'body', kind: 'changed', before: base().body, after: 'text' }] },
    { name: 'meta flag', change: (p) => { p.meta!.cacheHit = true; }, want: [{ path: 'meta.cacheHit', kind: 'added', after: true }] },
    { name: 'id and lane are ignored', change: (p) => { p.id = 'q'; p.lane = 3; }, want: [] },
  ];
  it.each(cases)('$name', ({ change, want }) => {
    const b = base();
    change(b);
    expect(diffPackets(base(), b)).toEqual(want);
  });

  it('from nothing, everything is added', () => {
    expect(diffPackets(undefined, base()).every((c) => c.kind === 'added')).toBe(true);
  });
});
