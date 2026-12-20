import { describe, expect, it } from 'vitest';
import { applyOp, applyOps, isTerminal, OpError, type Effect, type OpContext } from './ops';
import type { TransformOp } from '../../types';
import type { SimPacket } from '../sim/trace';

const packet = (): SimPacket => ({
  id: 'p1', lane: 0, kind: 'request', protocol: 'http',
  headers: { host: 'shop', authorization: 'Bearer x' },
  body: { sku: 42, nested: { a: 1 } },
  meta: {},
});

/** rng that returns the given values in turn. */
const ctxWith = (...values: number[]): OpContext => {
  let i = 0;
  return { rng: () => values[i++ % values.length] ?? 0, newId: () => 'gen-1' };
};

describe('applyOp', () => {
  const cases: {
    name: string;
    op: TransformOp;
    rng?: number[];
    packet?: Partial<SimPacket>;
    expectPacket?: (p: SimPacket) => void;
    effects?: Effect[];
  }[] = [
    { name: 'setHeader lowercases the name', op: { op: 'setHeader', args: { name: 'X-Trace', value: 'abc' } },
      expectPacket: (p) => expect(p.headers!['x-trace']).toBe('abc') },
    { name: 'setHeader $id generates', op: { op: 'setHeader', args: { name: 'x-id', value: '$id' } },
      expectPacket: (p) => expect(p.headers!['x-id']).toBe('gen-1') },
    { name: 'removeHeader', op: { op: 'removeHeader', args: { name: 'Authorization' } },
      expectPacket: (p) => expect(p.headers!.authorization).toBeUndefined() },
    { name: 'setField nested creates path', op: { op: 'setField', args: { path: 'a.b.c', value: 3 } },
      expectPacket: (p) => expect((p.body as any).a.b.c).toBe(3) },
    { name: 'setField on non-object body replaces it', op: { op: 'setField', args: { path: 'x', value: 1 } }, packet: { body: 'text' },
      expectPacket: (p) => expect(p.body).toEqual({ x: 1 }) },
    { name: 'removeField nested', op: { op: 'removeField', args: { path: 'nested.a' } },
      expectPacket: (p) => expect((p.body as any).nested).toEqual({}) },
    { name: 'removeField missing path is harmless', op: { op: 'removeField', args: { path: 'no.such' } },
      expectPacket: (p) => expect(p.body).toEqual(packet().body) },
    { name: 'setMeta', op: { op: 'setMeta', args: { key: 'tier', value: 'gold' } },
      expectPacket: (p) => expect(p.meta!.tier).toBe('gold') },
    { name: 'authCheck passes with header', op: { op: 'authCheck' },
      expectPacket: (p) => expect(p.meta!.authenticated).toBe(true), effects: [] },
    { name: 'authCheck fails without header', op: { op: 'authCheck', args: { header: 'x-api-key' } },
      effects: [{ type: 'fail', status: 401, message: 'missing x-api-key' }] },
    { name: 'authCheck custom status', op: { op: 'authCheck', args: { header: 'x-k', status: 403 } },
      effects: [{ type: 'fail', status: 403, message: 'missing x-k' }] },
    { name: 'cacheLookup hit', op: { op: 'cacheLookup', args: { hitRate: 0.5 } }, rng: [0.2],
      expectPacket: (p) => expect(p.meta!.cacheHit).toBe(true), effects: [] },
    { name: 'cacheLookup miss', op: { op: 'cacheLookup', args: { hitRate: 0.5 } }, rng: [0.8],
      expectPacket: (p) => expect(p.meta!.cacheHit).toBe(false), effects: [] },
    { name: 'cacheLookup hit responds when asked', op: { op: 'cacheLookup', args: { hitRate: 1, respondOnHit: true } }, rng: [0],
      effects: [{ type: 'respond', status: 200, body: packet().body }] },
    { name: 'route to list', op: { op: 'route', args: { to: ['a', 'b'] } }, effects: [{ type: 'route', to: ['a', 'b'] }] },
    { name: 'route to comma string', op: { op: 'route', args: { to: 'a, b' } }, effects: [{ type: 'route', to: ['a', 'b'] }] },
    { name: 'route weights picks by rng (first)', op: { op: 'route', args: { weights: { a: 1, b: 3 } } }, rng: [0.1],
      effects: [{ type: 'route', to: ['a'] }] },
    { name: 'route weights picks by rng (second)', op: { op: 'route', args: { weights: { a: 1, b: 3 } } }, rng: [0.9],
      effects: [{ type: 'route', to: ['b'] }] },
    { name: 'fanOut', op: { op: 'fanOut' }, effects: [{ type: 'fanOut' }] },
    { name: 'enqueue', op: { op: 'enqueue' }, effects: [{ type: 'enqueue' }] },
    { name: 'delay with jitter', op: { op: 'delay', args: { ms: 100, jitter: 50 } }, rng: [0.5], effects: [{ type: 'delay', ms: 125 }] },
    { name: 'fail always by default', op: { op: 'fail' }, effects: [{ type: 'fail', status: 500, message: 'failed' }] },
    { name: 'fail by probability, not drawn', op: { op: 'fail', args: { probability: 0.1 } }, rng: [0.5], effects: [] },
    { name: 'respond with body', op: { op: 'respond', args: { status: 201, body: { ok: true } } },
      effects: [{ type: 'respond', status: 201, body: { ok: true } }] },
    { name: 'respond echoes body', op: { op: 'respond' }, effects: [{ type: 'respond', status: 200, body: packet().body }] },
    { name: 'rateLimit rejects', op: { op: 'rateLimit', args: { rejectRate: 0.5 } }, rng: [0.1],
      effects: [{ type: 'fail', status: 429, message: 'rate limited' }] },
    { name: 'rateLimit lets through', op: { op: 'rateLimit', args: { rejectRate: 0.5 } }, rng: [0.9], effects: [] },
    { name: 'skip', op: { op: 'skip' }, effects: [{ type: 'skip' }] },
    { name: 'log', op: { op: 'log', args: { message: 'hi' } }, effects: [{ type: 'log', message: 'hi' }] },
  ];
  it.each(cases)('$name', ({ op, rng, packet: over, expectPacket, effects }) => {
    const input = { ...packet(), ...over };
    const before = structuredClone(input);
    const r = applyOp(input, op, ctxWith(...(rng ?? [0])));
    expect(input, 'input must not be mutated').toEqual(before);
    expectPacket?.(r.packet);
    if (effects) expect(r.effects).toEqual(effects);
  });
});

describe('applyOp rejects bad arguments', () => {
  const cases: { name: string; op: TransformOp; want: RegExp }[] = [
    { name: 'setHeader without name', op: { op: 'setHeader', args: { value: 'x' } }, want: /name is required/ },
    { name: 'setField without path', op: { op: 'setField', args: { value: 1 } }, want: /path is required/ },
    { name: 'cacheLookup hitRate out of range', op: { op: 'cacheLookup', args: { hitRate: 2 } }, want: /between 0 and 1/ },
    { name: 'delay not a number', op: { op: 'delay', args: { ms: 'soon' } }, want: /must be a number/ },
    { name: 'route with nothing', op: { op: 'route' }, want: /to or weights/ },
    { name: 'route negative weight', op: { op: 'route', args: { weights: { a: -1 } } }, want: /non-negative/ },
    { name: 'route zero weights', op: { op: 'route', args: { weights: { a: 0 } } }, want: /all be zero/ },
    { name: 'fail status out of range', op: { op: 'fail', args: { status: 200 } }, want: /between 400 and 599/ },
    { name: 'setMeta key as object', op: { op: 'setMeta', args: { key: {} } }, want: /must be text/ },
    { name: 'unknown op', op: { op: 'explode' as never }, want: /unknown op/ },
  ];
  it.each(cases)('$name', ({ op, want }) => {
    expect(() => applyOp(packet(), op, ctxWith(0))).toThrow(OpError);
    expect(() => applyOp(packet(), op, ctxWith(0))).toThrow(want);
  });
});

describe('applyOps', () => {
  it('threads the packet through each op', () => {
    const r = applyOps(packet(), [
      { op: 'setHeader', args: { name: 'a', value: '1' } },
      { op: 'setHeader', args: { name: 'b', value: '2' } },
    ], ctxWith(0));
    expect(r.packet.headers).toMatchObject({ a: '1', b: '2' });
  });

  const terminal: TransformOp[] = [{ op: 'fail' }, { op: 'respond' }, { op: 'skip' }];
  it.each(terminal)('stops after terminal $op', (op) => {
    const r = applyOps(packet(), [op, { op: 'setHeader', args: { name: 'after', value: 'x' } }], ctxWith(0));
    expect(r.packet.headers!.after).toBeUndefined();
    expect(r.effects.some(isTerminal)).toBe(true);
  });
});
