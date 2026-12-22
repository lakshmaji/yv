// What colour an arrow is. By default a board colours arrows by protocol
// family — every web call one colour, every queue another — so the eye can
// follow one kind of traffic across a busy board. A relation's own `color`
// wins; a board set to 'plain' colours only the relations that ask.
//
// Families rather than one colour per protocol: a board with fifteen
// protocols would need fifteen colours no one can tell apart. A protocol no
// family knows still gets a stable colour, hashed from its name, so it is
// the same on every machine and every run.
import type { BoardRelation, EdgeColors } from '../../types';

export interface Family {
  name: string;
  color: string;
  protocols: readonly string[];
}

export const FAMILIES: readonly Family[] = [
  { name: 'Web', color: '#58a6ff', protocols: ['http', 'https', 'rest', 'graphql', 'ws', 'wss', 'websocket', 'sse'] },
  { name: 'RPC', color: '#39c5cf', protocols: ['grpc', 'thrift', 'call', 'rpc', 'tcp', 'udp'] },
  { name: 'Messaging', color: '#3fb950', protocols: ['nats', 'mqtt', 'pubsub', 'redis-pubsub'] },
  { name: 'Queues & streams', color: '#d29922', protocols: ['sqs', 'sns', 'kafka', 'amqp', 'rabbitmq', 'kinesis', 'eventbridge'] },
  { name: 'Data', color: '#f778ba', protocols: ['sql', 'postgres', 'mysql', 'redis', 'memcached', 's3', 'dynamodb', 'mongodb'] },
];

/** For protocols no family knows; chosen to differ from every family colour. */
export const SPARE = ['#bc8cff', '#e3b341', '#ff7b72', '#a5d6ff', '#7ee787', '#ffa657'] as const;

const byProtocol = new Map(FAMILIES.flatMap((f) => f.protocols.map((p) => [p, f] as const)));

export function familyOf(protocol: string | undefined): Family | undefined {
  return protocol ? byProtocol.get(protocol.toLowerCase()) : undefined;
}

/** A stable pick from SPARE: the same name always lands on the same colour. */
function hashed(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SPARE[h % SPARE.length];
}

/** The protocol's colour, or undefined for a relation that names none. */
export function protocolColor(protocol: string | undefined): string | undefined {
  const p = protocol?.trim().toLowerCase();
  if (!p) return undefined;
  return familyOf(p)?.color ?? hashed(p);
}

/** One relation's arrow colour; undefined means the theme's neutral line. */
export function relationColor(r: Pick<BoardRelation, 'protocol' | 'color'>, mode: EdgeColors | undefined): string | undefined {
  if (r.color) return r.color;
  return mode === 'plain' ? undefined : protocolColor(r.protocol);
}

/**
 * The colour of an arrow standing for several relations (rolled up at a
 * higher level): theirs if they agree, otherwise neutral — a blend of two
 * families would read as a third.
 */
export function edgeColor(rs: readonly Pick<BoardRelation, 'protocol' | 'color'>[], mode: EdgeColors | undefined): string | undefined {
  const first = rs.length ? relationColor(rs[0], mode) : undefined;
  if (first === undefined) return undefined;
  // Compared as #rrggbb: '#abc' and '#AABBCC' are one colour, not a disagreement.
  const want = canonical(first);
  return rs.every((r) => {
    const c = relationColor(r, mode);
    return c !== undefined && canonical(c) === want;
  }) ? first : undefined;
}

export interface LegendEntry {
  label: string;
  color: string;
  protocols: string[];
  /** A protocol no family knows; the key folds these into one row. */
  other?: true;
}

/**
 * What the colours on this board mean: one row per family in use, then one
 * per protocol no family knows. Empty for a plain board. Per-arrow colours
 * are the author's own and are not explained here.
 */
export function legend(rs: readonly Pick<BoardRelation, 'protocol' | 'color'>[], mode: EdgeColors | undefined): LegendEntry[] {
  if (mode === 'plain') return [];
  const used = new Set(rs.filter((r) => !r.color).map((r) => r.protocol?.trim().toLowerCase()).filter((p): p is string => !!p));
  const out: LegendEntry[] = [];
  for (const f of FAMILIES) {
    const ps = f.protocols.filter((p) => used.has(p));
    if (ps.length) out.push({ label: f.name, color: f.color, protocols: ps });
  }
  for (const p of [...used].filter((p) => !familyOf(p)).sort()) out.push({ label: p, color: hashed(p), protocols: [p], other: true });
  return out;
}

/** What an <input type="color"> accepts: #rrggbb only. Neutral grey when there is no colour. */
export function pickerValue(c: string | undefined): string {
  return c ? canonical(c) : '#8b949e';
}

/** One spelling per colour: #rgb widened to #rrggbb, lower case. */
function canonical(c: string): string {
  if (/^#[0-9a-fA-F]{3}$/.test(c)) return `#${[...c.slice(1)].map((d) => d + d).join('')}`.toLowerCase();
  return c.toLowerCase();
}
