// Messages between the simulation host (UI thread) and its worker.
import type { Board, Workflow } from '../../types';
import type { Trace } from './trace';

export interface RunRequest {
  type: 'run';
  board: Board;
  workflow: Workflow;
  /** Transform ids whose user code hung on an earlier attempt. */
  timedOut: string[];
}

export type WorkerReply =
  | { type: 'user-code'; transformId: string }
  | { type: 'done'; trace: Trace }
  | { type: 'failed'; message: string };
