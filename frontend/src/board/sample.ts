// The boards offered to someone with none yet. They double as fixtures: the
// tests replay their workflows, and internal/board validates the same files.
import type { Board } from '../types';
import aws from './sample-board.json';
import chat from './sample-chat.json';

export const SAMPLES = {
  aws: { label: 'AWS shop', data: aws },
  chat: { label: 'Chat app', data: chat },
} as const;

export type SampleId = keyof typeof SAMPLES;

export function sampleBoard(id: SampleId = 'aws'): Board {
  // JSON imports are typed structurally; the Go test validates the real shape.
  return structuredClone(SAMPLES[id].data) as unknown as Board;
}
