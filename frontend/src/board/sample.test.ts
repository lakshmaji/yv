import { describe, expect, it } from 'vitest';
import { sampleBoard } from './sample';
import { simulate } from './sim/engine';
import { functionEvaluator } from './sim/evaluator';
import { buildHierarchy, childrenOf, LEVELS } from './model/hierarchy';
import { applyEdit, startHistory } from './model/edits';
import { getEntry } from './catalog/registry';
import type { Trace } from './sim/trace';

const b = sampleBoard();
const run = (id: string, seed?: number): Trace => {
  const wf = b.workflows!.find((w) => w.id === id)!;
  return simulate(b, seed === undefined ? wf : { ...wf, seed }, { evaluator: functionEvaluator() });
};
const visited = (t: Trace) => new Set(t.frames.filter((f) => f.kind === 'arrive').map((f) => f.at));

describe('sample board shape', () => {
  it('uses every C4 level', () => {
    expect(new Set(b.elements.map((e) => e.level))).toEqual(new Set(LEVELS));
  });

  it('opens on a small top level', () => {
    expect(childrenOf(buildHierarchy(b.elements), null).map((e) => e.id)).toEqual(['customer', 'shop', 'payments-provider', 'email']);
  });

  it('only uses catalog entries that exist', () => {
    for (const e of b.elements) expect(getEntry(e.catalogId), e.id).toBeDefined();
  });

  it('survives every edit-level invariant (re-adding each element in order)', () => {
    let h = startHistory({ ...b, elements: [], relations: [], workflows: undefined, transforms: undefined });
    for (const e of b.elements) h = { ...h, present: applyEdit(h.present, { type: 'addElement', element: e }) };
    for (const r of b.relations) h = { ...h, present: applyEdit(h.present, { type: 'addRelation', relation: r }) };
    expect(h.present.elements).toHaveLength(b.elements.length);
  });
});

describe('sample workflows', () => {
  const cases: { id: string; status: number; reaches: string[]; avoids: string[] }[] = [
    { id: 'checkout', status: 200, reaches: ['cognito', 'checkout-handler', 'order-repo', 'payments', 'payments-provider', 'sqs'], avoids: [] },
    { id: 'checkout-no-token', status: 401, reaches: ['cognito'], avoids: ['order-repo', 'payments'] },
    { id: 'blocked', status: 403, reaches: ['waf'], avoids: ['apigw', 'eks'] },
  ];
  it.each(cases)('$id answers $status', ({ id, status, reaches, avoids }) => {
    const t = run(id);
    expect(t.outcome.status).toBe(status);
    const seen = visited(t);
    for (const r of reaches) expect(seen.has(r), `reaches ${r}`).toBe(true);
    for (const a of avoids) expect(seen.has(a), `avoids ${a}`).toBe(false);
    expect(t.truncated).toBeUndefined();
  });

  it('checkout emails the customer on an async lane', () => {
    const t = run('checkout');
    expect(t.lanes.length).toBeGreaterThan(1);
    expect(t.frames.some((f) => f.lane > 0 && f.at === 'email')).toBe(true);
  });

  it('the database is skipped exactly when the cache hits', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const t = run('checkout', seed);
      if (t.outcome.status !== 200) continue;
      const ret = t.frames.find((f) => f.kind === 'return' && f.at === 'redis');
      if (!ret) continue;
      expect(visited(t).has('rds'), `seed ${seed}`).toBe(!ret.packet.meta!.cacheHit);
    }
  });
});
