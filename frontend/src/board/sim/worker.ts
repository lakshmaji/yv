// The simulation worker. User scripts run here: no DOM, no window.go, and a
// script that never returns is ended by the host terminating this worker.
import { simulate } from './engine';
import { functionEvaluator } from './evaluator';
import type { RunRequest, WorkerReply } from './protocol';

const post = (m: WorkerReply) => (self as unknown as { postMessage(m: WorkerReply): void }).postMessage(m);

self.onmessage = (e: MessageEvent<RunRequest>) => {
  const req = e.data;
  if (req?.type !== 'run') return;
  try {
    const trace = simulate(req.board, req.workflow, {
      evaluator: functionEvaluator(),
      timedOut: new Set(req.timedOut),
      latencies: req.latencies,
      // Posted before the code runs, so if it never returns the host
      // already knows which transform to blame.
      onUserCode: (transformId) => post({ type: 'user-code', transformId }),
    });
    post({ type: 'done', trace });
  } catch (err) {
    post({ type: 'failed', message: (err as Error).message });
  }
};
