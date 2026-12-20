// The output of a simulation: every step a packet took, as immutable frames.
// The time machine is an index into this array, which is why stepping back
// is free — nothing is recomputed, the earlier frame already exists.
import type { Packet } from '../../types';
import type { Scope } from '../model/scope';

export interface SimPacket extends Packet {
  id: string;
  lane: number;
  status?: number;
}

export type FrameKind =
  | 'start'      // the request enters at the workflow's entry
  | 'arrive'     // a packet reaches an element
  | 'transform'  // one transform ran at an element or relation
  | 'send'       // a request leaves along a relation
  | 'return'     // a response comes back along a relation
  | 'descend'    // an element hands the packet to one of its children
  | 'enqueue'    // an async lane was started
  | 'respond'    // an element answered
  | 'error'      // something failed: an op, a script, a limit
  | 'log'        // a log op
  | 'end';       // a lane finished

export interface AppliedTransform {
  id: string;
  name?: string;
  scope: Scope;
  ops: string[];
  /** The `when` expression was false, so nothing changed. */
  skipped?: boolean;
  error?: string;
}

export interface Frame {
  index: number;
  /** Simulated milliseconds since the request started. */
  t: number;
  lane: number;
  kind: FrameKind;
  /** The element this happens at; for send/return, where the packet leaves from. */
  at: string;
  /** For send/return/descend, where the packet is going. */
  to?: string;
  relationId?: string;
  /** The lane's packet after this frame. */
  packet: SimPacket;
  transform?: AppliedTransform;
  message?: string;
  error?: boolean;
}

export interface Lane {
  id: number;
  parent?: number;
  /** The element the lane starts at. */
  origin: string;
  kind: 'request' | 'async';
}

export interface Trace {
  workflowId: string;
  seed: number;
  frames: Frame[];
  lanes: Lane[];
  /** Set when a limit stopped the simulation; says which. */
  truncated?: string;
  outcome: { status: number; durationMs: number };
}
