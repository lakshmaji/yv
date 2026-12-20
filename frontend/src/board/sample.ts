// The board offered to someone with none yet. It doubles as a fixture: the
// tests replay its workflows, and internal/board validates the same file.
import type { Board } from '../types';
import sample from './sample-board.json';

export function sampleBoard(): Board {
  // JSON imports are typed structurally; the Go test validates the real shape.
  return structuredClone(sample) as unknown as Board;
}
