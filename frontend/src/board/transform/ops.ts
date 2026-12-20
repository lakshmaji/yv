// The declarative transform ops. Each takes a packet and returns a new one
// plus effects the simulator acts on (answer now, fail, skip, route…). Pure:
// randomness comes from ctx.rng, which the simulator seeds, so the same
// workflow and seed always replay the same way.
import type { TransformOp } from '../../types';
import type { SimPacket } from '../sim/trace';

export interface OpContext {
  rng: () => number;
  newId: () => string;
}

export type Effect =
  | { type: 'respond'; status: number; body?: unknown }
  | { type: 'fail'; status: number; message: string }
  | { type: 'skip' }
  | { type: 'route'; to: string[] }
  | { type: 'fanOut' }
  | { type: 'enqueue' }
  | { type: 'delay'; ms: number }
  | { type: 'log'; message: string };

/** Effects after which no further op in the transform runs. */
export function isTerminal(e: Effect): boolean {
  return e.type === 'respond' || e.type === 'fail' || e.type === 'skip';
}

export interface OpResult {
  packet: SimPacket;
  effects: Effect[];
}

export class OpError extends Error {}

type Args = Record<string, unknown>;

function str(a: Args, key: string, def?: string): string {
  const v = a[key];
  if (v === undefined || v === null || v === '') {
    if (def !== undefined) return def;
    throw new OpError(`${key} is required`);
  }
  if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
    throw new OpError(`${key} must be text`);
  }
  return String(v);
}

function num(a: Args, key: string, def: number, min = -Infinity, max = Infinity): number {
  const v = a[key];
  if (v === undefined || v === null || v === '') return def;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) throw new OpError(`${key} must be a number`);
  if (n < min || n > max) throw new OpError(`${key} must be between ${min} and ${max}`);
  return n;
}

function bool(a: Args, key: string, def: boolean): boolean {
  const v = a[key];
  return v === undefined ? def : v === true || v === 'true';
}

function list(a: Args, key: string): string[] {
  const v = a[key];
  if (v === undefined) return [];
  if (typeof v === 'string') return v.split(',').map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(v)) return v.map(String);
  throw new OpError(`${key} must be a list`);
}

function clonePacket(p: SimPacket): SimPacket {
  return structuredClone(p);
}

function bodyObject(p: SimPacket): Record<string, unknown> {
  if (p.body && typeof p.body === 'object' && !Array.isArray(p.body)) return p.body as Record<string, unknown>;
  const b: Record<string, unknown> = {};
  p.body = b;
  return b;
}

function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split('.').filter(Boolean);
  if (!parts.length) throw new OpError('path is required');
  let cur = obj;
  for (const k of parts.slice(0, -1)) {
    const next = cur[k];
    if (!next || typeof next !== 'object' || Array.isArray(next)) cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
}

function removePath(obj: Record<string, unknown>, path: string) {
  const parts = path.split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const k of parts.slice(0, -1)) {
    if (!cur || typeof cur !== 'object') return;
    cur = (cur as Record<string, unknown>)[k];
  }
  if (cur && typeof cur === 'object') delete (cur as Record<string, unknown>)[parts[parts.length - 1]];
}

/** Applies one op. Throws OpError when its arguments are unusable. */
export function applyOp(input: SimPacket, op: TransformOp, ctx: OpContext): OpResult {
  const a: Args = op.args ?? {};
  const p = clonePacket(input);
  p.headers ??= {};
  p.meta ??= {};
  const effects: Effect[] = [];

  switch (op.op) {
    case 'setHeader': {
      const value = str(a, 'value', '');
      p.headers[str(a, 'name').toLowerCase()] = value === '$id' ? ctx.newId() : value;
      break;
    }
    case 'removeHeader':
      delete p.headers[str(a, 'name').toLowerCase()];
      break;
    case 'setField':
      setPath(bodyObject(p), str(a, 'path'), a.value);
      break;
    case 'removeField':
      removePath(bodyObject(p), str(a, 'path'));
      break;
    case 'setMeta':
      p.meta[str(a, 'key')] = a.value;
      break;
    case 'authCheck': {
      const header = str(a, 'header', 'authorization').toLowerCase();
      if (!p.headers[header]) {
        effects.push({ type: 'fail', status: num(a, 'status', 401, 400, 599), message: `missing ${header}` });
      } else {
        p.meta.authenticated = true;
      }
      break;
    }
    case 'cacheLookup': {
      const hit = ctx.rng() < num(a, 'hitRate', 0.5, 0, 1);
      p.meta.cacheHit = hit;
      if (hit && bool(a, 'respondOnHit', false)) effects.push({ type: 'respond', status: 200, body: p.body });
      break;
    }
    case 'route': {
      const weights = a.weights;
      if (weights && typeof weights === 'object' && !Array.isArray(weights)) {
        const entries = Object.entries(weights as Record<string, unknown>).map(([k, v]) => [k, Number(v)] as const);
        if (entries.some(([, w]) => !Number.isFinite(w) || w < 0)) throw new OpError('weights must be non-negative numbers');
        const total = entries.reduce((s, [, w]) => s + w, 0);
        if (total <= 0) throw new OpError('weights must not all be zero');
        let r = ctx.rng() * total;
        const pick = entries.find(([, w]) => (r -= w) < 0) ?? entries[entries.length - 1];
        effects.push({ type: 'route', to: [pick[0]] });
      } else {
        const to = list(a, 'to');
        if (!to.length) throw new OpError('to or weights is required');
        effects.push({ type: 'route', to });
      }
      break;
    }
    case 'fanOut':
      effects.push({ type: 'fanOut' });
      break;
    case 'enqueue':
      effects.push({ type: 'enqueue' });
      break;
    case 'delay':
      effects.push({ type: 'delay', ms: num(a, 'ms', 0, 0, 600000) + ctx.rng() * num(a, 'jitter', 0, 0, 600000) });
      break;
    case 'fail':
      if (ctx.rng() < num(a, 'probability', 1, 0, 1)) {
        effects.push({ type: 'fail', status: num(a, 'status', 500, 400, 599), message: str(a, 'message', 'failed') });
      }
      break;
    case 'respond':
      effects.push({ type: 'respond', status: num(a, 'status', 200, 100, 599), body: 'body' in a ? a.body : p.body });
      break;
    case 'rateLimit':
      if (ctx.rng() < num(a, 'rejectRate', 0, 0, 1)) {
        effects.push({ type: 'fail', status: num(a, 'status', 429, 400, 599), message: 'rate limited' });
      }
      break;
    case 'skip':
      effects.push({ type: 'skip' });
      break;
    case 'log':
      effects.push({ type: 'log', message: str(a, 'message', '') });
      break;
    default:
      throw new OpError(`unknown op ${(op as TransformOp).op}`);
  }
  return { packet: p, effects };
}

/** Applies ops in order, stopping after the first terminal effect. */
export function applyOps(input: SimPacket, ops: readonly TransformOp[], ctx: OpContext): OpResult {
  let packet = input;
  const effects: Effect[] = [];
  for (const op of ops) {
    const r = applyOp(packet, op, ctx);
    packet = r.packet;
    effects.push(...r.effects);
    if (r.effects.some(isTerminal)) break;
  }
  return { packet, effects };
}
