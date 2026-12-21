// The documented example board, replayed: the doc's claims about what a
// workflow does are only true if the simulator agrees. internal/board's
// spec_test.go checks the same file parses and validates.
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Board } from '../types';
import { simulate } from './sim/engine';
import { functionEvaluator } from './sim/evaluator';
import source from '../../../docs/examples/board.yaml?raw';

const board = parse(source) as Board;
const run = (seed: number, headers?: Record<string, string>) => {
  const wf = board.workflows![0];
  return simulate(board, { ...wf, seed, request: { ...wf.request, headers: headers ?? wf.request.headers } }, { evaluator: functionEvaluator() });
};
const arrived = (t: ReturnType<typeof run>) => new Set(t.frames.filter((f) => f.kind === 'arrive').map((f) => f.at));

describe('docs/examples/board.yaml', () => {
  it('creates an order and mails on an async lane', () => {
    const t = run(42);
    expect(t.outcome.status).toBe(200);
    for (const id of ['gateway', 'handler', 'sso', 'cache', 'events']) expect(arrived(t).has(id), id).toBe(true);
    expect(t.frames.some((f) => f.lane > 0 && f.at === 'mailer')).toBe(true);
    const priced = t.frames.find((f) => f.transform?.id === 'price');
    expect((priced?.packet.body as { total: number }).total).toBe(50);
  });

  it('the mailer gets every event and one billing worker shares each', () => {
    const billed = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const t = run(seed);
      const consumers = t.frames.filter((f) => f.lane > 0 && f.kind === 'arrive').map((f) => f.at);
      expect(consumers.filter((id) => id === 'mailer'), `seed ${seed}`).toHaveLength(1);
      const billing = consumers.filter((id) => id.startsWith('billing-'));
      expect(billing, `seed ${seed}`).toHaveLength(1);
      billed.add(billing[0]);
    }
    // The queue group really is shared, not pinned to one member.
    expect(billed).toEqual(new Set(['billing-1', 'billing-2']));
  });

  it('is refused without a token', () => {
    const t = run(42, {});
    expect(t.outcome.status).toBe(401);
    expect(arrived(t).has('db')).toBe(false);
  });

  it('the database is skipped exactly on a cache hit', () => {
    const seen = new Set<boolean>();
    for (let seed = 1; seed <= 20; seed++) {
      const t = run(seed);
      const hit = t.frames.find((f) => f.kind === 'return' && f.at === 'cache')?.packet.meta?.cacheHit;
      const skipped = t.frames.some((f) => f.at === 'db' && f.transform?.id === 'skip-on-hit' && !f.message?.includes('when false'));
      expect(skipped, `seed ${seed}`).toBe(hit === true);
      seen.add(hit === true);
    }
    // Both branches were exercised, so the loop proved something.
    expect(seen).toEqual(new Set([true, false]));
  });
});
