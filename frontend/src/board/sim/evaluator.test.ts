import { describe, expect, it } from 'vitest';
import { functionEvaluator, ScriptError } from './evaluator';
import type { SimPacket } from './trace';

const packet = (): SimPacket => ({ id: 'p1', lane: 0, headers: { host: 'x' }, body: { n: 2 }, meta: { tier: 'gold' } });
const ctx = { elementId: 'e', transformId: 't', t: 0, rng: () => 0.5 };

describe('when', () => {
  const cases: { expr: string; want: boolean }[] = [
    { expr: 'true', want: true },
    { expr: 'headers.host === "x"', want: true },
    { expr: 'body.n > 1', want: true },
    { expr: 'meta.tier === "silver"', want: false },
    { expr: 'packet.id === "p1"', want: true },
    { expr: 'meta.missing', want: false },
  ];
  it.each(cases)('$expr → $want', ({ expr, want }) => {
    expect(functionEvaluator().when(expr, packet())).toBe(want);
  });

  it('cannot change the packet', () => {
    const p = packet();
    functionEvaluator().when('(headers.host = "changed", true)', p);
    expect(p.headers!.host).toBe('x');
  });
});

describe('script', () => {
  const cases: { name: string; src: string; check: (p: SimPacket) => void }[] = [
    { name: 'returns a modified packet', src: 'packet.body.n = 3; return packet', check: (p) => expect(p.body).toEqual({ n: 3 }) },
    { name: 'mutates without returning', src: 'packet.meta.x = 1', check: (p) => expect(p.meta!.x).toBe(1) },
    { name: 'header names are lowercased and values stringified', src: 'packet.headers["X-N"] = 5; return packet',
      check: (p) => expect(p.headers!['x-n']).toBe('5') },
    { name: 'identity fields are kept', src: 'return { ...packet, id: "evil", lane: 9 }', check: (p) => expect([p.id, p.lane]).toEqual(['p1', 0]) },
    { name: 'ctx is available', src: 'packet.meta.at = ctx.elementId; packet.meta.r = ctx.rng(); return packet',
      check: (p) => expect(p.meta).toMatchObject({ at: 'e', r: 0.5 }) },
  ];
  it.each(cases)('$name', ({ src, check }) => {
    const input = packet();
    const out = functionEvaluator().script(src, input, ctx);
    check(out);
    expect(input, 'input must not be mutated').toEqual(packet());
  });

  const bad: { name: string; src: string; want: RegExp }[] = [
    { name: 'syntax error', src: 'return (', want: /does not compile/ },
    { name: 'returns a number', src: 'return 1', want: /must return the packet/ },
    { name: 'returns an array', src: 'return []', want: /must return the packet/ },
    { name: 'returns a function inside', src: 'packet.body = () => 1; return packet', want: /cannot be copied/ },
  ];
  it.each(bad)('rejects: $name', ({ src, want }) => {
    expect(() => functionEvaluator().script(src, packet(), ctx)).toThrow(ScriptError);
    expect(() => functionEvaluator().script(src, packet(), ctx)).toThrow(want);
  });

  it('a script cannot reach the Go bridge from strict mode globals', () => {
    // In the worker there is no window at all; here we only check strict mode.
    expect(() => functionEvaluator().script('undeclared = 1', packet(), ctx)).toThrow(ReferenceError);
  });
});
