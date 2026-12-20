import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSimRunner, SimTimeoutError, type WorkerLike } from './host';
import type { RunRequest, WorkerReply } from './protocol';
import type { Trace } from './trace';
import type { Board, Workflow } from '../../types';

const board: Board = { id: 'b', name: 'B', version: 1, elements: [{ id: 'a', level: 'context', name: 'a' }], relations: [] };
const workflow: Workflow = { id: 'w', name: 'W', entry: 'a', request: {} };
const trace = (timedOut: string[]): Trace => ({
  workflowId: 'w', seed: 1, frames: [], lanes: [], outcome: { status: 200, durationMs: timedOut.length },
});

/**
 * A scripted fake worker. `script` decides, per attempt, what the worker
 * sends: a list of replies, or 'hang' after the listed replies.
 */
type Behaviour = (req: RunRequest) => { replies: WorkerReply[]; hang?: boolean; error?: string };

function fakeSpawner(behaviour: Behaviour) {
  const spawned: { req?: RunRequest; terminated: boolean }[] = [];
  const spawn = (): WorkerLike => {
    const rec: { req?: RunRequest; terminated: boolean } = { terminated: false };
    spawned.push(rec);
    const w: WorkerLike = {
      onmessage: null,
      onerror: null,
      terminate: () => { rec.terminated = true; },
      postMessage(req) {
        rec.req = req;
        const b = behaviour(req);
        queueMicrotask(() => {
          if (b.error) return w.onerror?.({ message: b.error } as ErrorEvent);
          for (const m of b.replies) w.onmessage?.({ data: m } as MessageEvent<WorkerReply>);
        });
      },
    };
    return w;
  };
  return { spawn, spawned };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createSimRunner', () => {
  const cases: {
    name: string;
    behaviour: Behaviour;
    attempts: number;
    result?: { timedOut: string[] };
    error?: RegExp;
  }[] = [
    {
      name: 'returns the trace on the first try',
      behaviour: (r) => ({ replies: [{ type: 'done', trace: trace(r.timedOut) }] }),
      attempts: 1, result: { timedOut: [] },
    },
    {
      name: 'retries past one hanging script',
      behaviour: (r) => r.timedOut.includes('s1')
        ? { replies: [{ type: 'done', trace: trace(r.timedOut) }] }
        : { replies: [{ type: 'user-code', transformId: 's1' }], hang: true },
      attempts: 2, result: { timedOut: ['s1'] },
    },
    {
      name: 'retries past two hanging scripts',
      behaviour: (r) => {
        if (!r.timedOut.includes('s1')) return { replies: [{ type: 'user-code', transformId: 's1' }], hang: true };
        if (!r.timedOut.includes('s2')) return { replies: [{ type: 'user-code', transformId: 's2' }], hang: true };
        return { replies: [{ type: 'done', trace: trace(r.timedOut) }] };
      },
      attempts: 3, result: { timedOut: ['s1', 's2'] },
    },
    {
      name: 'gives up when nothing user-written is to blame',
      behaviour: () => ({ replies: [], hang: true }),
      attempts: 1, error: /did not finish/,
    },
    {
      name: 'gives up when the same script hangs twice',
      behaviour: () => ({ replies: [{ type: 'user-code', transformId: 's1' }], hang: true }),
      attempts: 2, error: /did not finish/,
    },
    {
      name: 'passes on a simulation failure',
      behaviour: () => ({ replies: [{ type: 'failed', message: 'entry ghost is not on the board' }] }),
      attempts: 1, error: /entry ghost/,
    },
    {
      name: 'passes on a worker crash',
      behaviour: () => ({ replies: [], error: 'worker exploded' }),
      attempts: 1, error: /worker exploded/,
    },
  ];

  it.each(cases)('$name', async ({ behaviour, attempts, result, error }) => {
    const { spawn, spawned } = fakeSpawner(behaviour);
    const runner = createSimRunner(spawn, { timeoutMs: 100, maxRetries: 5 });
    const p = runner.run(board, workflow);
    const settled = p.then((t) => ({ t }), (e: Error) => ({ e }));
    await vi.runAllTimersAsync();
    const out = await settled;

    expect(spawned).toHaveLength(attempts);
    expect(spawned.every((s) => s.terminated), 'every worker is terminated').toBe(true);
    if (result) {
      expect('t' in out && out.t.outcome.durationMs).toBe(result.timedOut.length);
      expect(spawned.at(-1)!.req!.timedOut).toEqual(result.timedOut);
    }
    if (error) {
      expect('e' in out && out.e.message).toMatch(error);
    }
  });

  it('stops after maxRetries distinct hangs', async () => {
    let n = 0;
    const { spawn, spawned } = fakeSpawner(() => ({ replies: [{ type: 'user-code', transformId: `s${n++}` }], hang: true }));
    const p = createSimRunner(spawn, { timeoutMs: 10, maxRetries: 2 }).run(board, workflow).catch((e) => e);
    await vi.runAllTimersAsync();
    const e = await p;
    expect(e).toBeInstanceOf(SimTimeoutError);
    expect(e.message).toMatch(/more than 2/);
    expect(spawned).toHaveLength(3);
  });
});

describe('latencies the worker cannot look up', () => {
  const cases: { name: string; opt?: () => Record<string, number>; want: Record<string, number> }[] = [
    { name: 'sends what the option returns', opt: () => ({ 'custom.ledger': 40 }), want: { 'custom.ledger': 40 } },
    { name: 'asks again on every run, so an edited component counts', opt: (() => { let n = 0; return () => ({ 'custom.x': ++n }); })(), want: { 'custom.x': 1 } },
  ];
  it.each(cases)('$name', async ({ opt, want }) => {
    const { spawn, spawned } = fakeSpawner((r) => ({ replies: [{ type: 'done', trace: trace(r.timedOut) }] }));
    const p = createSimRunner(spawn, { latencies: opt }).run(board, workflow);
    await vi.runAllTimersAsync();
    await p;
    expect(spawned[0].req!.latencies).toEqual(want);
  });
});
