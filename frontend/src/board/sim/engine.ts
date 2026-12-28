// Replays a workflow over a board, producing a Trace.
//
// The request enters at the workflow's entry and moves hop by hop:
//
//   1. arrive at an element; spend its latency
//   2. run its resolved transforms (board → ancestors → element → workflow)
//   3. act on their effects: fail / respond / skip end the visit; route
//      narrows where it goes next
//   4. an element with children hands the request to one (an entry child —
//      one no sibling calls — picked by the seeded rng)
//   5. otherwise call each outgoing relation in order — its own, or a leaf's
//      nearest ancestor's — running relation transforms first, starting a
//      lane for async relations, and merging each response's meta back so
//      later calls see e.g. meta.cacheHit. enqueue / fanOut answer 202 now
//      and deliver to one consumer / every subscriber on async lanes, each
//      through its relation's transforms; a relation's group makes the
//      subscribers sharing it compete
//
// Each lane is simulated whole, async lanes after the request lane, but the
// trace is then ordered by simulated time: lanes running at the same moment
// interleave, so a fan-out replays as consumers working in parallel rather
// than one after another. Everything random is drawn from one rng seeded by
// the workflow, so a run is reproducible.
import type { Board, BoardRelation, Workflow } from '../../types';
import { getEntry } from '../catalog/registry';
import { ancestorsOf, buildHierarchy, childrenOf, isUnder, type Hierarchy } from '../model/hierarchy';
import { applyOp, isTerminal, OpError, type Effect } from '../transform/ops';
import { elementTransforms, relationTransforms, type ResolvedTransform } from '../transform/resolve';
import type { Evaluator } from './evaluator';
import { seededRng } from './rng';
import type { AppliedTransform, Frame, Lane, SimPacket, Trace } from './trace';

export interface SimOptions {
  evaluator: Evaluator;
  maxFrames?: number;
  maxDepth?: number;
  /** Transform ids whose script or `when` hung earlier; they report a timeout instead of running. */
  timedOut?: ReadonlySet<string>;
  /** Called before any user code runs, so a host can tell which one hung. */
  onUserCode?: (transformId: string) => void;
  /**
   * Latency by catalog id, ahead of the catalog's own. The worker has no list
   * of the user's components, so the host sends theirs here.
   */
  latencies?: Readonly<Record<string, number>>;
}

export const DEFAULT_MAX_FRAMES = 5000;
export const DEFAULT_MAX_DEPTH = 32;
const NETWORK_MS = 1;

class Truncated extends Error {}

interface Visit {
  res: SimPacket;
  t: number;
}

interface PendingLane {
  parent: number;
  from: string;
  rel: BoardRelation;
  packet: SimPacket;
  t: number;
  /** A queue's or topic's delivery that its arrow's transforms failed. */
  fail?: Fail;
}

type Fail = Extract<Effect, { type: 'fail' }>;

export function simulate(board: Board, workflow: Workflow, opts: SimOptions): Trace {
  return new Sim(board, workflow, opts).run();
}

class Sim {
  private readonly h: Hierarchy;
  private readonly rng: () => number;
  private readonly frames: Frame[] = [];
  private readonly lanes: Lane[] = [];
  private readonly pending: PendingLane[] = [];
  private readonly maxFrames: number;
  private readonly maxDepth: number;
  private packetSeq = 0;
  private idSeq = 0;
  private readonly seed: number;

  constructor(private readonly board: Board, private readonly wf: Workflow, private readonly opts: SimOptions) {
    this.h = buildHierarchy(board.elements);
    this.seed = wf.seed ?? 1;
    this.rng = seededRng(this.seed);
    this.maxFrames = opts.maxFrames ?? DEFAULT_MAX_FRAMES;
    this.maxDepth = opts.maxDepth ?? DEFAULT_MAX_DEPTH;
  }

  run(): Trace {
    let truncated: string | undefined;
    let outcome = { status: 0, durationMs: 0 };
    try {
      if (!this.h.byId.has(this.wf.entry)) throw new Error(`entry ${this.wf.entry} is not on the board`);
      this.lanes.push({ id: 0, origin: this.wf.entry, kind: 'request' });
      const req: SimPacket = {
        kind: 'request', protocol: 'http', headers: {}, body: undefined, meta: {},
        ...structuredClone(this.wf.request ?? {}),
        id: this.nextPacketId(), lane: 0,
      };
      req.headers = Object.fromEntries(Object.entries(req.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
      this.frame({ kind: 'start', lane: 0, t: 0, at: this.wf.entry, packet: req, message: `${this.wf.name} starts` });
      const { res, t } = this.visit(this.wf.entry, req, 0, 0, 0, new Set());
      outcome = { status: res.status ?? 200, durationMs: t };
      this.frame({ kind: 'end', lane: 0, t, at: this.wf.entry, packet: res, message: `responded ${res.status}`, error: (res.status ?? 200) >= 400 });
      this.drainAsync();
    } catch (e) {
      if (!(e instanceof Truncated)) throw e;
      truncated = e.message;
    }
    return { workflowId: this.wf.id, seed: this.seed, frames: byTime(this.frames), lanes: this.lanes, truncated, outcome };
  }

  // ── frames ────────────────────────────────────────────────────────────

  private frame(f: Omit<Frame, 'index'>) {
    if (this.frames.length >= this.maxFrames) {
      throw new Truncated(`stopped after ${this.maxFrames} frames — is something calling itself?`);
    }
    this.frames.push({ ...f, index: this.frames.length, packet: structuredClone(f.packet) });
  }

  private nextPacketId() {
    return `p${++this.packetSeq}`;
  }

  private response(req: SimPacket, status: number, body?: unknown): SimPacket {
    return {
      id: this.nextPacketId(), lane: req.lane, kind: 'response', protocol: req.protocol,
      status, headers: {}, body: body === undefined ? req.body : body, meta: { ...req.meta },
    };
  }

  // ── visiting an element ───────────────────────────────────────────────

  private latency(catalogId: string | undefined): number {
    const own = catalogId ? this.opts.latencies?.[catalogId] : undefined;
    return own ?? getEntry(catalogId)?.latencyMs ?? 1;
  }

  private visit(at: string, input: SimPacket, lane: number, t0: number, depth: number, stack: Set<string>): Visit {
    let t = t0 + this.latency(this.h.byId.get(at)?.catalogId);
    let packet: SimPacket = { ...structuredClone(input), lane };
    this.frame({ kind: 'arrive', lane, t, at, packet });

    if (depth >= this.maxDepth) {
      this.frame({ kind: 'error', lane, t, at, packet, message: `call depth passed ${this.maxDepth}`, error: true });
      return { res: this.response(packet, 508), t };
    }
    if (stack.has(at)) {
      this.frame({ kind: 'error', lane, t, at, packet, message: 'loop: this element is already handling the request', error: true });
      return { res: this.response(packet, 508), t };
    }
    const callStack = new Set(stack).add(at);

    // Transforms.
    const effects: Effect[] = [];
    for (const rt of elementTransforms(this.board, this.h, at, this.wf)) {
      const r = this.runTransform(rt, packet, at, lane, t);
      packet = r.packet;
      for (const e of r.effects) {
        if (e.type === 'delay') t += e.ms;
        else effects.push(e);
      }
      if (r.effects.some(isTerminal)) break;
    }

    const fail = effects.find((e) => e.type === 'fail');
    if (fail && fail.type === 'fail') {
      const res = this.response(packet, fail.status, { error: fail.message });
      this.frame({ kind: 'error', lane, t, at, packet: res, message: fail.message, error: true });
      return { res, t };
    }
    const respond = effects.find((e) => e.type === 'respond');
    if (respond && respond.type === 'respond') {
      const res = this.response(packet, respond.status, respond.body);
      this.frame({ kind: 'respond', lane, t, at, packet: res, message: `answered ${respond.status}` });
      return { res, t };
    }
    if (effects.some((e) => e.type === 'skip')) {
      const res = this.response(packet, 204);
      this.frame({ kind: 'respond', lane, t, at, packet: res, message: 'skipped onward calls' });
      return { res, t };
    }

    const route = effects.filter((e): e is Extract<Effect, { type: 'route' }> => e.type === 'route').flatMap((e) => e.to);
    const routed = (rels: BoardRelation[]) => (route.length ? rels.filter((r) => route.includes(r.to) || route.includes(r.id)) : rels);
    const enqueue = effects.some((e) => e.type === 'enqueue');
    const fanOut = effects.some((e) => e.type === 'fanOut');

    // A container hands the request to what is inside it; its own relations
    // are then inherited by the child that ends up making the call.
    const kids = enqueue || fanOut ? [] : this.entryChildren(at, route);
    if (kids.length) {
      const child = kids[Math.floor(this.rng() * kids.length)];
      this.frame({ kind: 'descend', lane, t, at, to: child.id, packet });
      return this.visit(child.id, packet, lane, t, depth + 1, callStack);
    }

    let outgoing = this.outgoing(at);
    if (!outgoing.length) outgoing = this.inherited(at);
    outgoing = routed(outgoing);

    // Queues and topics answer now and deliver later.
    if ((enqueue || fanOut) && outgoing.length) {
      // A queue has competing consumers: one gets the message. A topic or
      // stream delivers to every subscriber — and subscribers sharing a
      // group (a NATS queue group, a Kafka consumer group) compete within it.
      const targets = fanOut ? this.subscribers(outgoing) : [this.pick(outgoing)];
      let delivering = 0;
      for (const rel of targets) {
        // The arrow's transforms are the subscription: they can filter the
        // message, delay it or fail it, and the publisher is answered anyway.
        const { sent, delay, skipped, fail } = this.cross(rel, packet, at, lane, t, false);
        if (skipped) continue;
        this.startLane(lane, at, rel, sent, t, delay, fail);
        delivering++;
      }
      const res = this.response(packet, 202, { accepted: true });
      this.frame({ kind: 'respond', lane, t, at, packet: res, message: fanOut ? `published to ${delivering}` : 'queued' });
      return { res, t };
    }

    for (const rel of outgoing) {
      // Relation transforms see the packet as the caller sends it.
      const { sent, delay, skipped, fail } = this.cross(rel, packet, at, lane, t, true);
      t += delay;
      if (fail) {
        const res = this.response(sent, fail.status, { error: fail.message });
        this.frame({ kind: 'error', lane, t, at, to: rel.to, relationId: rel.id, packet: res, message: fail.message, error: true });
        return { res, t };
      }
      if (skipped) continue;

      if (rel.mode === 'async') {
        this.startLane(lane, at, rel, sent, t);
        continue;
      }

      t += NETWORK_MS;
      this.frame({ kind: 'send', lane, t, at, to: rel.to, relationId: rel.id, packet: sent });
      const v = this.visit(rel.to, sent, lane, t, depth + 1, callStack);
      t = v.t + NETWORK_MS;
      this.frame({ kind: 'return', lane, t, at: rel.to, to: at, relationId: rel.id, packet: v.res });
      packet = { ...packet, meta: { ...packet.meta, ...v.res.meta } };
      if ((v.res.status ?? 200) >= 400) {
        const res = this.response(packet, v.res.status!, v.res.body);
        this.frame({ kind: 'error', lane, t, at, packet: res, message: `${this.name(rel.to)} returned ${v.res.status}`, error: true });
        return { res, t };
      }
    }

    const res = this.response(packet, 200);
    this.frame({ kind: 'respond', lane, t, at, packet: res, message: 'answered 200' });
    return { res, t };
  }

  /**
   * Runs a relation's transforms on a packet about to cross it. `waits` is
   * whether the sender's clock waits for their delays.
   */
  private cross(rel: BoardRelation, packet: SimPacket, at: string, lane: number, t: number, waits: boolean) {
    let sent = packet;
    let delay = 0;
    let skipped = false;
    let fail: Fail | undefined;
    for (const rt of relationTransforms(this.board, rel.id)) {
      const r = this.runTransform(rt, sent, at, lane, waits ? t + delay : t, rel);
      sent = r.packet;
      for (const e of r.effects) {
        if (e.type === 'delay') delay += e.ms;
        else if (e.type === 'skip') skipped = true;
        else if (e.type === 'fail') fail ??= e;
      }
      if (r.effects.some(isTerminal)) break;
    }
    return { sent, delay, skipped, fail };
  }

  private pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.rng() * xs.length)];
  }

  /** Every ungrouped subscriber, plus one member of each group, in board order. */
  private subscribers(rels: BoardRelation[]): BoardRelation[] {
    const groups = new Map<string, BoardRelation[]>();
    for (const r of rels) {
      if (!r.group) continue;
      const members = groups.get(r.group);
      // Appended in place: copying the group per member is quadratic in its size.
      if (members) members.push(r);
      else groups.set(r.group, [r]);
    }
    const chosen = new Set([...groups.values()].map((members) => this.pick(members)));
    return rels.filter((r) => !r.group || chosen.has(r));
  }

  private name(id: string) {
    return this.h.byId.get(id)?.name ?? id;
  }

  private outgoing(at: string): BoardRelation[] {
    return this.board.relations.filter((r) => r.from === at);
  }

  /** Children nothing else inside the parent calls: where a request lands. */
  private entryChildren(at: string, route: string[]) {
    const kids = childrenOf(this.h, at);
    if (route.length) {
      const routed = kids.filter((k) => route.includes(k.id));
      if (routed.length) return routed;
    }
    const called = new Set(
      this.board.relations.filter((r) => isUnder(this.h, r.from, at)).map((r) => r.to),
    );
    const entries = kids.filter((k) => !called.has(k.id));
    return entries.length ? entries : [...kids];
  }

  /** The nearest ancestor's relations to somewhere outside it. */
  private inherited(at: string): BoardRelation[] {
    for (const anc of ancestorsOf(this.h, at)) {
      const rels = this.outgoing(anc).filter((r) => !isUnder(this.h, r.to, anc));
      if (rels.length) return rels;
    }
    return [];
  }

  // ── transforms ────────────────────────────────────────────────────────

  private runTransform(rt: ResolvedTransform, packet: SimPacket, at: string, lane: number, t: number, rel?: BoardRelation) {
    const { transform: tr, scope } = rt;
    const applied: AppliedTransform = { id: tr.id, name: tr.name, scope, ops: (tr.ops ?? []).map((o) => o.op) };
    const where = { lane, t, at, to: rel?.to, relationId: rel?.id };
    const fail = (message: string) => {
      this.frame({ kind: 'error', ...where, packet, transform: { ...applied, error: message }, message: `${tr.name || tr.id}: ${message}`, error: true });
      return { packet, effects: [] as Effect[] };
    };

    if (tr.when) {
      if (this.opts.timedOut?.has(tr.id)) return fail('when expression timed out');
      let ok: boolean;
      try {
        this.opts.onUserCode?.(tr.id);
        ok = this.opts.evaluator.when(tr.when, packet);
      } catch (e) {
        return fail(`when: ${(e as Error).message}`);
      }
      if (!ok) {
        this.frame({ kind: 'transform', ...where, packet, transform: { ...applied, skipped: true }, message: `${tr.name || tr.id} (when false)` });
        return { packet, effects: [] as Effect[] };
      }
    }

    let p = packet;
    const effects: Effect[] = [];
    try {
      for (const op of tr.ops ?? []) {
        const r = applyOp(p, op, { rng: this.rng, newId: () => `${this.seed.toString(36)}-${(++this.idSeq).toString(36)}` });
        p = r.packet;
        effects.push(...r.effects);
        if (r.effects.some(isTerminal)) break;
      }
    } catch (e) {
      if (e instanceof OpError) return fail(e.message);
      throw e;
    }

    if (tr.script && !effects.some(isTerminal)) {
      if (this.opts.timedOut?.has(tr.id)) return fail('script timed out');
      try {
        this.opts.onUserCode?.(tr.id);
        p = this.opts.evaluator.script(tr.script, p, { elementId: at, transformId: tr.id, t, rng: this.rng });
      } catch (e) {
        return fail(`script: ${(e as Error).message}`);
      }
    }

    this.frame({ kind: 'transform', ...where, packet: p, transform: applied, message: tr.name || tr.id });
    for (const e of effects) {
      if (e.type === 'log') this.frame({ kind: 'log', ...where, packet: p, message: e.message });
    }
    return { packet: p, effects };
  }

  // ── async lanes ───────────────────────────────────────────────────────

  private startLane(parent: number, from: string, rel: BoardRelation, packet: SimPacket, t: number, delay = 0, fail?: Fail) {
    const id = this.lanes.length;
    this.lanes.push({ id, parent, origin: from, kind: 'async' });
    const msg: SimPacket = { ...structuredClone(packet), id: this.nextPacketId(), lane: id, kind: 'message' };
    this.frame({ kind: 'enqueue', lane: parent, t, at: from, to: rel.to, relationId: rel.id, packet: msg, message: `lane ${id} → ${this.name(rel.to)}` });
    this.pending.push({ parent, from, rel, packet: msg, t: t + delay, fail });
  }

  private drainAsync() {
    while (this.pending.length) {
      const job = this.pending.shift()!;
      const lane = job.packet.lane;
      if (job.fail) {
        const res = this.response(job.packet, job.fail.status, { error: job.fail.message });
        this.frame({ kind: 'error', lane, t: job.t, at: job.from, to: job.rel.to, relationId: job.rel.id, packet: res, message: job.fail.message, error: true });
        this.frame({ kind: 'end', lane, t: job.t, at: job.from, packet: res, message: `lane ${lane} done (${job.fail.status})`, error: true });
        continue;
      }
      let t = job.t + NETWORK_MS;
      this.frame({ kind: 'send', lane, t, at: job.from, to: job.rel.to, relationId: job.rel.id, packet: job.packet });
      const v = this.visit(job.rel.to, job.packet, lane, t, 1, new Set());
      t = v.t;
      this.frame({ kind: 'end', lane, t, at: job.rel.to, packet: v.res, message: `lane ${lane} done (${v.res.status})`, error: (v.res.status ?? 200) >= 400 });
    }
  }
}

/**
 * Frames in simulated-time order, renumbered. The sort is stable, so frames
 * at the same moment keep the order they were made in: a lane's own frames
 * never reorder (time within a lane only moves forward), and the frame that
 * starts a lane always comes before the lane's first step, which is later.
 */
export function byTime(frames: Frame[]): Frame[] {
  return frames
    .map((f, i) => ({ f, i }))
    .sort((a, b) => a.f.t - b.f.t || a.i - b.i)
    .map(({ f }, index) => ({ ...f, index }));
}
