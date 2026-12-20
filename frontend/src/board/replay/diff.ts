// What changed in a packet between two frames — the "action diff" of the
// time machine.
import type { SimPacket } from '../sim/trace';

export interface Change {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before?: unknown;
  after?: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function pathJoin(base: string, key: string | number): string {
  if (typeof key === 'number') return `${base}[${key}]`;
  return base ? `${base}.${key}` : key;
}

function walk(a: unknown, b: unknown, path: string, out: Change[]) {
  if (Object.is(a, b)) return;
  if (a === undefined) return void out.push({ path, kind: 'added', after: b });
  if (b === undefined) return void out.push({ path, kind: 'removed', before: a });
  if (isObject(a) && isObject(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) walk(a[k], b[k], pathJoin(path, k), out);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) walk(a[i], b[i], pathJoin(path, i), out);
    return;
  }
  out.push({ path, kind: 'changed', before: a, after: b });
}

const FIELDS = ['kind', 'protocol', 'status', 'headers', 'body', 'meta'] as const;

/** Changes from a to b, over the fields a user cares about. */
export function diffPackets(a: SimPacket | undefined, b: SimPacket | undefined): Change[] {
  const out: Change[] = [];
  for (const f of FIELDS) walk(a?.[f], b?.[f], f, out);
  return out;
}
