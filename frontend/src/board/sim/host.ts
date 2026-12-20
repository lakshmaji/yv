// Runs simulations off the UI thread and survives user code that never
// returns: on a timeout the worker is terminated, the transform it was in is
// marked timed out, and the run is retried — so the trace shows "script
// timed out" at the right hop instead of the app freezing.
import type { Board, Workflow } from '../../types';
import { customLatencies } from '../catalog/custom';
import type { RunRequest, WorkerReply } from './protocol';
import type { Trace } from './trace';

/** The part of Worker the host uses; tests pass a fake. */
export interface WorkerLike {
  postMessage(m: RunRequest): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<WorkerReply>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

export interface SimRunnerOptions {
  timeoutMs?: number;
  maxRetries?: number;
  /** Latencies the worker cannot look up itself; the user's components by default. */
  latencies?: () => Record<string, number>;
}

export interface SimRunner {
  run(board: Board, workflow: Workflow): Promise<Trace>;
}

export class SimTimeoutError extends Error {}

export function spawnSimWorker(): WorkerLike {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;
}

type Attempt = { kind: 'done'; trace: Trace } | { kind: 'timeout'; culprit?: string };

export function createSimRunner(spawn: () => WorkerLike = spawnSimWorker, o: SimRunnerOptions = {}): SimRunner {
  const timeoutMs = o.timeoutMs ?? 3000;
  const maxRetries = o.maxRetries ?? 5;
  const latencies = o.latencies ?? customLatencies;

  const attempt = (board: Board, workflow: Workflow, timedOut: string[]) =>
    new Promise<Attempt>((resolve, reject) => {
      const w = spawn();
      let culprit: string | undefined;
      const finish = () => {
        clearTimeout(timer);
        w.onmessage = null;
        w.onerror = null;
        w.terminate();
      };
      const timer = setTimeout(() => {
        finish();
        resolve({ kind: 'timeout', culprit });
      }, timeoutMs);
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'user-code') culprit = m.transformId;
        else if (m.type === 'done') {
          finish();
          resolve({ kind: 'done', trace: m.trace });
        } else if (m.type === 'failed') {
          finish();
          reject(new Error(m.message));
        }
      };
      w.onerror = (e) => {
        finish();
        reject(new Error(e.message || 'simulation worker failed'));
      };
      // Plain JSON copies: the board may hold Solid store proxies.
      w.postMessage(JSON.parse(JSON.stringify({ type: 'run', board, workflow, timedOut, latencies: latencies() })));
    });

  return {
    async run(board, workflow) {
      const timedOut: string[] = [];
      for (let i = 0; i <= maxRetries; i++) {
        const r = await attempt(board, workflow, timedOut);
        if (r.kind === 'done') return r.trace;
        if (!r.culprit || timedOut.includes(r.culprit)) {
          throw new SimTimeoutError(`simulation did not finish within ${timeoutMs}ms`);
        }
        timedOut.push(r.culprit);
      }
      throw new SimTimeoutError(`more than ${maxRetries} transforms timed out`);
    },
  };
}
