// The real worker module, driven through the real host. @vitest/web-worker
// runs the worker in-process, so this proves the message protocol and the
// engine wiring; the timeout path is covered with a fake in host.test.ts,
// since an in-process worker cannot be interrupted.
import '@vitest/web-worker';
import { describe, expect, it } from 'vitest';
import { createSimRunner, type WorkerLike } from './host';
import type { Board, Workflow } from '../../types';

const spawn = (): WorkerLike =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

const board: Board = {
  id: 'b', name: 'B', version: 1,
  elements: [
    { id: 'api', level: 'container', name: 'API', transforms: [{ id: 'stamp', script: 'packet.meta.worker = typeof window; return packet' }] },
    { id: 'db', level: 'container', name: 'DB' },
  ],
  relations: [{ id: 'r', from: 'api', to: 'db' }],
};
const wf: Workflow = { id: 'w', name: 'W', entry: 'api', seed: 3, request: { body: { a: 1 } } };

describe('simulation worker', () => {
  it('returns a trace for a workflow', async () => {
    const t = await createSimRunner(spawn).run(board, wf);
    expect(t.outcome.status).toBe(200);
    expect(t.frames.filter((f) => f.kind === 'send').map((f) => f.to)).toEqual(['db']);
  });

  it('runs scripts inside the worker', async () => {
    const t = await createSimRunner(spawn).run(board, wf);
    const atDb = t.frames.find((f) => f.kind === 'arrive' && f.at === 'db')!;
    expect(atDb.packet.meta!.worker).toBeDefined();
  });

  it('is deterministic across workers', async () => {
    const r = createSimRunner(spawn);
    expect(await r.run(board, wf)).toEqual(await r.run(board, wf));
  });

  it("spends a user component's latency, which only the host knows", async () => {
    const custom: Board = { ...board, elements: board.elements.map((e) => (e.id === 'db' ? { ...e, catalogId: 'custom.ledger' } : e)) };
    const runner = createSimRunner(spawn, { latencies: () => ({ 'custom.ledger': 500 }) });
    const t = await runner.run(custom, wf);
    const arrive = (at: string) => t.frames.find((f) => f.kind === 'arrive' && f.at === at)!.t;
    expect(arrive('db') - arrive('api')).toBeGreaterThanOrEqual(500);
  });

  it('reports a simulation failure', async () => {
    await expect(createSimRunner(spawn).run(board, { ...wf, entry: 'ghost' })).rejects.toThrow(/not on the board/);
  });
});
